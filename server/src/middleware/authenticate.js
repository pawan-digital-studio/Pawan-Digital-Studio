import User from '../models/User.js'

export async function resolveSessionUser(session) {
  if (!session?.userId) return null

  const user = await User.findById(session.userId).select('+sessionVersion')
  if (
    !user ||
    user.accountStatus !== 'active' ||
    user.sessionVersion !== session.sessionVersion
  ) {
    return null
  }

  return user
}

export async function authenticate(request, response, next) {
  const sessionUserId = request.session?.userId
  if (!sessionUserId) {
    return response.status(401).json({ error: 'Authentication required.' })
  }

  const user = await resolveSessionUser(request.session)
  if (!user) {
    await new Promise((resolve, reject) => {
      request.session.destroy((error) => error ? reject(error) : resolve())
    })
    response.clearCookie('pds.sid', { path: '/api' })
    return response.status(401).json({ error: 'Authentication required.' })
  }

  request.user = user
  return next()
}
