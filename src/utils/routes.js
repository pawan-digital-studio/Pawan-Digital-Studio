const routes = new Map([
  ['/', 'home'],
  ['/account', 'account'],
  ['/settings', 'account'],
  ['/admin', 'admin-dashboard'],
  ['/admin/dashboard', 'admin-dashboard'],
  ['/admin/enquiries', 'admin-enquiries'],
  ['/admin/support', 'admin-support'],
  ['/admin/chat', 'admin-support'],
  ['/admin/settings', 'admin-settings'],
  ['/chat', 'chat'],
  ['/support', 'chat'],
  ['/verify-2fa', 'two-factor'],
  ['/forgot-password', 'forgot-password'],
  ['/reset-password', 'reset-password'],
  ['/signup', 'signup'],
  ['/verify-email', 'verify-email'],
])

function normalizePathname(pathname) {
  const withoutTrailingSlashes = pathname.replace(/\/+$/, '')
  return withoutTrailingSlashes || '/'
}

export function resolveAppRoute(pathname, search = '') {
  const normalizedPath = normalizePathname(pathname)
  const query = new URLSearchParams(search)

  if (normalizedPath === '/') {
    if (query.has('demo')) return { type: 'demo', slug: query.get('demo') || '' }
    if (query.has('case-study')) {
      return { type: 'case-study', slug: query.get('case-study') || '' }
    }
  }

  const type = routes.get(normalizedPath)
  if (type) return { type }

  const projectPath = normalizedPath.match(/^\/projects\/([^/]+)$/)
  if (projectPath) {
    try {
      return { type: 'case-study', slug: decodeURIComponent(projectPath[1]) }
    } catch {
      return { type: 'not-found' }
    }
  }

  return { type: 'not-found' }
}
