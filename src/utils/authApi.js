const apiOrigin = import.meta.env.DEV
  ? (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
  : ''
const authUrl = (path) => `${apiOrigin}/api/auth${path}`
const adminUrl = (path) => `${apiOrigin}/api/admin${path}`
const supportUrl = (path) => `${apiOrigin}/api/support${path}`

class AuthApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'AuthApiError'
    this.status = status
  }
}

async function readResponse(response) {
  if (response.status === 204) return null

  let payload
  try {
    payload = await response.json()
  } catch {
    throw new AuthApiError('The account service returned an invalid response.', response.status)
  }

  if (!response.ok) {
    throw new AuthApiError(
      payload?.error || `The account request failed (${response.status}).`,
      response.status,
    )
  }
  return payload
}

async function getCsrfToken() {
  const response = await fetch(authUrl('/csrf'), { credentials: 'include' })
  const payload = await readResponse(response)
  if (typeof payload?.csrfToken !== 'string' || !payload.csrfToken) {
    throw new AuthApiError('The account service did not provide a CSRF token.', response.status)
  }
  return payload.csrfToken
}

async function apiRequest(url, { method = 'GET', body } = {}) {
  const headers = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (method !== 'GET') headers['X-CSRF-Token'] = await getCsrfToken()

  const response = await fetch(url, {
    method,
    credentials: 'include',
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  return readResponse(response)
}

export function authRequest(path, options) {
  return apiRequest(authUrl(path), options)
}

export function adminRequest(path, options) {
  return apiRequest(adminUrl(path), options)
}

export function supportRequest(path, options) {
  return apiRequest(supportUrl(path), options)
}

export { AuthApiError }
