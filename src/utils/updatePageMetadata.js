const metaContents = {
  'meta[name="description"]': 'description',
  'meta[property="og:title"]': 'title',
  'meta[property="og:description"]': 'description',
  'meta[name="twitter:title"]': 'title',
  'meta[name="twitter:description"]': 'description',
}

export function updatePageMetadata({ title, description }) {
  const previousTitle = document.title
  const previousContent = Object.keys(metaContents).map((selector) => {
    const element = document.head.querySelector(selector)
    return element ? element.getAttribute('content') : null
  })

  document.title = title
  Object.entries(metaContents).forEach(([selector, key]) => {
    const element = document.head.querySelector(selector)
    element?.setAttribute('content', key === 'title' ? title : description)
  })

  return () => {
    document.title = previousTitle
    Object.keys(metaContents).forEach((selector, index) => {
      const element = document.head.querySelector(selector)
      if (element && previousContent[index] !== null) {
        element.setAttribute('content', previousContent[index])
      }
    })
  }
}
