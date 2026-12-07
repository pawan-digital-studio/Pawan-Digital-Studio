const metaContents = {
  'meta[name="description"]': 'description',
  'meta[property="og:title"]': 'title',
  'meta[property="og:description"]': 'description',
  'meta[name="twitter:title"]': 'title',
  'meta[name="twitter:description"]': 'description',
  'meta[property="og:url"]': 'canonicalUrl',
  'meta[name="robots"]': 'robots',
}

export function updatePageMetadata({
  title,
  description,
  canonicalPath = window.location.pathname,
  robots = 'index,follow',
}) {
  const previousTitle = document.title
  const previousContent = new Map()
  Object.keys(metaContents).forEach((selector) => {
    const element = document.head.querySelector(selector)
    if (element) previousContent.set(selector, element.getAttribute('content'))
  })

  const canonicalElement = document.head.querySelector('link[rel="canonical"]')
  const previousCanonical = canonicalElement?.getAttribute('href') ?? null
  const canonicalUrl = new URL(canonicalPath, window.location.origin).href

  document.title = title
  Object.entries(metaContents).forEach(([selector, key]) => {
    const element = document.head.querySelector(selector)
    if (!element) return
    const content = {
      title,
      description,
      canonicalUrl,
      robots,
    }[key]
    element.setAttribute('content', content)
  })
  canonicalElement?.setAttribute('href', canonicalUrl)

  return () => {
    document.title = previousTitle
    previousContent.forEach((content, selector) => {
      const element = document.head.querySelector(selector)
      element?.setAttribute('content', content)
    })
    if (canonicalElement && previousCanonical !== null) {
      canonicalElement.setAttribute('href', previousCanonical)
    }
  }
}
