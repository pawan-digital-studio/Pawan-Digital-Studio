
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { projects } from './src/data/projects.js'

const backendTarget = 'http://127.0.0.1:5000'

function getProductionOrigin() {
  const configuredSiteUrl = process.env.PDS_SITE_URL?.trim()
  const vercelProductionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  const configuredUrl = configuredSiteUrl || vercelProductionHost
  if (!configuredUrl) return null

  let productionUrl
  try {
    let productionUrlInput = configuredUrl
    if (!configuredSiteUrl && !/^https?:\/\//i.test(configuredUrl)) {
      productionUrlInput = `https://${configuredUrl}`
    }
    productionUrl = new URL(productionUrlInput)
  } catch {
    throw new Error('PDS_SITE_URL must be a valid production HTTPS origin.')
  }

  if (
    productionUrl.protocol !== 'https:' ||
    productionUrl.username ||
    productionUrl.password ||
    productionUrl.pathname !== '/' ||
    productionUrl.search ||
    productionUrl.hash
  ) {
    throw new Error('PDS_SITE_URL must be a production HTTPS origin without credentials, path, query, or fragment.')
  }

  return productionUrl.origin
}

function productionSeoFiles() {
  let outputDirectory
  let productionOrigin = null

  return {
    name: 'production-seo-files',
    apply: 'build',
    transformIndexHtml(html) {
      if (productionOrigin) return html.replaceAll('__PDS_SITE_ORIGIN__', productionOrigin)
      return html.replace(/^[ \t]*<(?:link|meta)\b[^>]*__PDS_SITE_ORIGIN__[^>]*>\r?\n/gm, '')
    },
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir)
      productionOrigin = getProductionOrigin()
    },
    closeBundle() {
      if (!productionOrigin) {
        this.warn('Skipping sitemap.xml generation: PDS_SITE_URL is not set.')
        return
      }

      const locations = [
        `${productionOrigin}/`,
        ...projects.map((project) => `${productionOrigin}/projects/${project.slug}`),
      ]
      const sitemap = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...locations.map((location) => `  <url><loc>${location}</loc></url>`),
        '</urlset>',
        '',
      ].join('\n')
      const robots = [
        'User-agent: *',
        'Allow: /',
        `Sitemap: ${productionOrigin}/sitemap.xml`,
        '',
      ].join('\n')

      writeFileSync(resolve(outputDirectory, 'sitemap.xml'), sitemap)
      writeFileSync(resolve(outputDirectory, 'robots.txt'), robots)
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), productionSeoFiles()],
  server: {
    proxy: {
      '/api': {
        target: backendTarget,
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
