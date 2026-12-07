import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let vite
let SocialLinks

before(async () => {
  vite = await createServer({
    configFile: './vite.config.js',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  })
  ;({ SocialLinks } = await vite.ssrLoadModule('/src/components/SocialLinks.jsx'))
})

after(async () => {
  await vite?.close()
})

test('shared social links render all four platform brand marks and keep inactive accounts labeled', () => {
  const html = renderToStaticMarkup(createElement(SocialLinks))

  for (const platform of ['instagram', 'facebook', 'youtube', 'linkedin']) {
    assert.match(html, new RegExp(`social-brand-icon-${platform}`))
  }
  assert.equal((html.match(/Coming Soon/g) || []).length, 4)
  assert.doesNotMatch(html, /href="https:\/\/www\.instagram\.com/)
  assert.doesNotMatch(html, /WhatsApp|whatsapp/)
  assert.doesNotMatch(html, /lucide-/)
})
