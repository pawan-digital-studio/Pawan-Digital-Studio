import { timingSafeEqual } from 'node:crypto'

export function requireCsrf(request, response, next) {
  const expected = request.session?.csrfToken
  const provided = request.get('x-csrf-token')
  const expectedBuffer = typeof expected === 'string' ? Buffer.from(expected) : null
  const providedBuffer = typeof provided === 'string' ? Buffer.from(provided) : null

  if (
    !expectedBuffer ||
    !providedBuffer ||
    expectedBuffer.length !== providedBuffer.length ||
    !timingSafeEqual(expectedBuffer, providedBuffer)
  ) {
    return response.status(403).json({ error: 'Invalid or missing CSRF token.' })
  }

  return next()
}
