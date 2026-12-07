import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-account-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
for (const name of [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'SMTP_FROM',
]) {
  process.env[name] = ''
}

const [
  { default: session },
  { default: mongoose },
  { default: User },
  { createApp },
  { default: argon2 },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/User.js'),
  import('../src/app.js'),
  import('argon2'),
])

let server
let baseUrl
let previousReadyState

before(async () => {
  previousReadyState = mongoose.connection.readyState
  mongoose.connection.readyState = 1
  server = createApp(new session.MemoryStore()).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
  mongoose.connection.readyState = previousReadyState
})

async function login(email, password) {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const csrfCookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: csrfCookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ email, password }),
  })
  assert.equal(loginResponse.status, 200)
  return {
    cookie: loginResponse.headers.get('set-cookie').split(';')[0],
    ...(await loginResponse.json()),
  }
}

test('profile, password, and theme APIs are scoped to the authenticated user', async (context) => {
  const originalPassword = 'Correct Horse Battery 123!'
  const originalPasswordHash = await argon2.hash(originalPassword, {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
  })
  const user = {
    _id: 'account-user-1',
    id: 'account-user-1',
    name: 'Account Customer',
    email: 'account@example.com',
    phone: null,
    role: 'customer',
    accountStatus: 'active',
    emailVerified: true,
    emailVerifiedAt: new Date(),
    themePreference: 'system',
    sessionVersion: 0,
    passwordHash: originalPasswordHash,
    createdAt: new Date(),
  }
  context.mock.method(User, 'findOne', () => ({ select: async () => user }))
  context.mock.method(User, 'findById', () => ({ select: async () => user }))

  const updateCalls = []
  context.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    updateCalls.push({ filter, update })
    Object.assign(user, update.$set)
    if (update.$unset?.phone) delete user.phone
    return user
  })
  let passwordUpdate
  const accountUpdates = []
  context.mock.method(User, 'updateOne', async (filter, update) => {
    accountUpdates.push({ filter, update })
    passwordUpdate = { filter, update }
    if (update.$set?.passwordHash) user.passwordHash = update.$set.passwordHash
    user.sessionVersion += update.$inc.sessionVersion
    return { modifiedCount: 1 }
  })

  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const initialCookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: initialCookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ email: user.email, password: originalPassword }),
  })
  assert.equal(loginResponse.status, 200)
  const loginBody = await loginResponse.json()
  const sessionCookie = loginResponse.headers.get('set-cookie').split(';')[0]
  assert.equal(loginBody.user.themePreference, 'system')

  const profileResponse = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: sessionCookie },
  })
  assert.equal(profileResponse.status, 200)
  const profileBody = await profileResponse.json()
  assert.equal(profileBody.user.themePreference, 'system')
  assert.equal(Object.hasOwn(profileBody.user, 'passwordHash'), false)
  assert.equal(Object.hasOwn(profileBody.user, 'sessionVersion'), false)
  assert.equal(Object.hasOwn(profileBody.user, 'emailVerificationTokenHash'), false)

  const profileUpdate = await fetch(`${baseUrl}/api/auth/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ name: 'Updated Customer', phone: '555-0100' }),
  })
  assert.equal(profileUpdate.status, 200)
  assert.equal((await profileUpdate.json()).user.name, 'Updated Customer')
  assert.deepEqual(updateCalls[0].filter, {
    _id: user._id,
    accountStatus: 'active',
  })
  assert.deepEqual(updateCalls[0].update.$set, {
    name: 'Updated Customer',
    phone: '555-0100',
  })

  const roleInjection = await fetch(`${baseUrl}/api/auth/me`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ role: 'admin' }),
  })
  assert.equal(roleInjection.status, 400)

  const themeResponse = await fetch(`${baseUrl}/api/auth/theme`, {
    headers: { Cookie: sessionCookie },
  })
  assert.equal(themeResponse.status, 200)
  assert.deepEqual(await themeResponse.json(), { themePreference: 'system' })

  const themeUpdate = await fetch(`${baseUrl}/api/auth/theme`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ themePreference: 'dark' }),
  })
  assert.equal(themeUpdate.status, 200)
  assert.deepEqual(await themeUpdate.json(), { themePreference: 'dark' })
  assert.deepEqual(updateCalls[1].filter, {
    _id: user._id,
    accountStatus: 'active',
  })

  const invalidTheme = await fetch(`${baseUrl}/api/auth/theme`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ themePreference: 'contrast' }),
  })
  assert.equal(invalidTheme.status, 400)

  const incorrectPassword = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({
      currentPassword: 'Incorrect password',
      newPassword: 'Another Correct Password 123!',
    }),
  })
  assert.equal(incorrectPassword.status, 401)

  const passwordUpdateResponse = await fetch(`${baseUrl}/api/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({
      currentPassword: originalPassword,
      newPassword: 'Another Correct Password 123!',
    }),
  })
  assert.equal(passwordUpdateResponse.status, 200)
  assert.deepEqual(await passwordUpdateResponse.json(), {
    message: 'Password changed successfully.',
  })
  assert.equal(passwordUpdate.filter._id, user._id)
  assert.equal(passwordUpdate.filter.passwordHash, originalPasswordHash)
  assert.equal(passwordUpdate.filter.sessionVersion, 0)
  assert.equal(passwordUpdate.update.$inc.sessionVersion, 1)

  const currentSessionProfile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: sessionCookie },
  })
  assert.equal(currentSessionProfile.status, 200)
  assert.equal((await currentSessionProfile.json()).user.name, 'Updated Customer')
  const otherSession = await login(user.email, 'Another Correct Password 123!')

  const missingSessionCsrf = await fetch(`${baseUrl}/api/auth/sessions/revoke-others`, {
    method: 'POST',
    headers: { Cookie: sessionCookie },
    body: '{}',
  })
  assert.equal(missingSessionCsrf.status, 403)

  const revokeSessions = await fetch(`${baseUrl}/api/auth/sessions/revoke-others`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: '{}',
  })
  assert.equal(revokeSessions.status, 200)
  assert.deepEqual(await revokeSessions.json(), {
    message: 'Other sessions have been signed out.',
  })
  assert.deepEqual(accountUpdates[1], {
    filter: {
      _id: user._id,
      accountStatus: 'active',
      sessionVersion: 1,
    },
    update: { $inc: { sessionVersion: 1 } },
  })

  const retainedSessionProfile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: sessionCookie },
  })
  assert.equal(retainedSessionProfile.status, 200)
  assert.equal(user.sessionVersion, 2)

  const revokedSessionProfile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: otherSession.cookie },
  })
  assert.equal(revokedSessionProfile.status, 401)
})
