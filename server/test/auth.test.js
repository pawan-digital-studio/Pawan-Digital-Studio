import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-auth-test'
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
  { default: Customer },
  { createApp },
  { requireAdmin, requireCustomer },
  { default: argon2 },
] =
  await Promise.all([
    import('express-session'),
    import('mongoose'),
    import('../src/models/User.js'),
    import('../src/models/Customer.js'),
    import('../src/app.js'),
    import('../src/middleware/authorizeRole.js'),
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

test('auth routes validate CSRF, create customer-only accounts, manage sessions, and reset passwords', async (context) => {
  const passwordHash = await argon2.hash('Correct Horse Battery 123!', {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
  })
  let duplicate = false
  let foundUser = {
    id: 'customer-1',
    name: 'Test Customer',
    email: 'customer@example.com',
    phone: null,
    role: 'customer',
    accountStatus: 'active',
    emailVerified: false,
    sessionVersion: 0,
    passwordHash,
    createdAt: new Date('2025-01-01T00:00:00.000Z'),
  }
  const createMock = context.mock.method(Customer, 'create', async (data) => {
    if (duplicate) {
      const error = new Error('duplicate key')
      error.code = 11000
      throw error
    }
    return { ...data, id: 'customer-1', emailVerified: false, createdAt: foundUser.createdAt }
  })
  context.mock.method(User, 'findOne', () => ({ select: async () => foundUser }))
  context.mock.method(User, 'findById', () => ({ select: async () => foundUser }))
  const validVerificationToken = 'd'.repeat(64)
  const expiredVerificationToken = 'f'.repeat(64)
  const verificationTokenExpirations = new Map([
    [
      createHash('sha256').update(validVerificationToken).digest('hex'),
      new Date(Date.now() + 60 * 60 * 1000),
    ],
    [
      createHash('sha256').update(expiredVerificationToken).digest('hex'),
      new Date(Date.now() - 60 * 60 * 1000),
    ],
  ])
  let verificationConsumed = false
  let verificationFilter
  let verificationUpdate
  let resetFilter
  let resetUpdate
  let resetConsumed = false
  context.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    if (Object.hasOwn(filter, 'emailVerificationTokenHash')) {
      verificationFilter = filter
      verificationUpdate = update
      const tokenExpiresAt = verificationTokenExpirations.get(
        filter.emailVerificationTokenHash,
      )
      if (
        !tokenExpiresAt ||
        tokenExpiresAt <= filter.emailVerificationExpiresAt.$gt ||
        verificationConsumed
      ) {
        return null
      }
      verificationConsumed = true
      foundUser = { ...foundUser, emailVerified: true, emailVerifiedAt: new Date() }
      return foundUser
    }

    resetFilter = filter
    resetUpdate = update
    if (resetConsumed) return null
    resetConsumed = true
    return foundUser
  })

  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  assert.equal(csrfResponse.status, 200)
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const unauthenticatedResend = await fetch(`${baseUrl}/api/auth/resend-verification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({}),
  })
  assert.equal(unauthenticatedResend.status, 401)
  const health = await fetch(`${baseUrl}/api/health`)
  assert.equal(health.status, 200)

  const missingCsrf = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: 'Correct Horse Battery 123!',
    }),
  })
  assert.equal(missingCsrf.status, 403)

  const roleInjection = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: 'Correct Horse Battery 123!',
      role: 'admin',
    }),
  })
  assert.equal(roleInjection.status, 400)

  const ownerRoleInjection = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: 'Correct Horse Battery 123!',
      role: 'owner',
    }),
  })
  assert.equal(ownerRoleInjection.status, 400)

  const registrationStartedAt = Date.now()
  const registration = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      name: 'Test Customer',
      email: ' CUSTOMER@EXAMPLE.COM ',
      phone: '+91 9876543210',
      password: 'Correct Horse Battery 123!',
    }),
  })
  assert.equal(registration.status, 201)
  const registrationBody = await registration.json()
  assert.equal(registrationBody.user.role, 'customer')
  assert.equal(registrationBody.user.email, 'customer@example.com')
  assert.equal(Object.hasOwn(registrationBody.user, 'passwordHash'), false)
  assert.equal(Object.hasOwn(registrationBody.user, 'emailVerificationTokenHash'), false)
  assert.equal(Object.hasOwn(registrationBody.user, 'emailVerificationExpiresAt'), false)
  assert.equal(registrationBody.verificationEmailSent, false)
  assert.equal(createMock.mock.calls[0].arguments[0].role, 'customer')
  assert.equal(createMock.mock.calls[0].arguments[0].email, 'customer@example.com')
  assert.equal(createMock.mock.calls[0].arguments[0].phone, '+91 9876543210')
  assert.match(createMock.mock.calls[0].arguments[0].passwordHash, /^\$argon2id\$/)
  assert.notEqual(createMock.mock.calls[0].arguments[0].passwordHash, 'Correct Horse Battery 123!')
  const createdVerificationData = createMock.mock.calls[0].arguments[0]
  assert.match(createdVerificationData.emailVerificationTokenHash, /^[a-f0-9]{64}$/)
  assert.ok(
    createdVerificationData.emailVerificationExpiresAt.getTime() >=
      registrationStartedAt + 24 * 60 * 60 * 1000 - 1000,
  )
  assert.ok(
    createdVerificationData.emailVerificationExpiresAt.getTime() <=
      registrationStartedAt + 24 * 60 * 60 * 1000 + 1000,
  )

  const validVerification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ token: validVerificationToken }),
  })
  assert.equal(validVerification.status, 200)
  assert.equal(verificationFilter.emailVerificationTokenHash, createHash('sha256')
    .update(validVerificationToken)
    .digest('hex'))
  assert.ok(verificationFilter.emailVerificationExpiresAt.$gt instanceof Date)
  assert.equal(verificationFilter.emailVerified, false)
  assert.equal(verificationUpdate.$set.emailVerified, true)
  assert.ok(verificationUpdate.$set.emailVerifiedAt instanceof Date)
  assert.deepEqual(verificationUpdate.$unset, {
    emailVerificationTokenHash: 1,
    emailVerificationExpiresAt: 1,
  })

  const invalidVerification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ token: 'e'.repeat(64) }),
  })
  assert.equal(invalidVerification.status, 400)
  assert.deepEqual(await invalidVerification.json(), {
    error: 'Invalid or expired email verification token.',
  })

  const expiredVerification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ token: expiredVerificationToken }),
  })
  assert.equal(expiredVerification.status, 400)
  assert.deepEqual(await expiredVerification.json(), {
    error: 'Invalid or expired email verification token.',
  })

  const reusedVerification = await fetch(`${baseUrl}/api/auth/verify-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ token: validVerificationToken }),
  })
  assert.equal(reusedVerification.status, 400)
  assert.deepEqual(await reusedVerification.json(), {
    error: 'Invalid or expired email verification token.',
  })

  duplicate = true
  const duplicateResponse = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      name: 'Test Customer',
      email: 'customer@example.com',
      password: 'Correct Horse Battery 123!',
    }),
  })
  assert.equal(duplicateResponse.status, 409)
  duplicate = false

  const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ email: 'customer@example.com', password: 'wrong-password' }),
  })
  assert.equal(invalidLogin.status, 401)
  assert.deepEqual(await invalidLogin.json(), { error: 'Invalid email or password.' })

  foundUser = { ...foundUser, accountStatus: 'suspended' }
  const blockedLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      email: 'customer@example.com',
      password: 'Correct Horse Battery 123!',
    }),
  })
  assert.equal(blockedLogin.status, 401)
  foundUser = { ...foundUser, accountStatus: 'active' }

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({
      email: ' CUSTOMER@example.com ',
      password: 'Correct Horse Battery 123!',
    }),
  })
  assert.equal(login.status, 200)
  const loginBody = await login.json()
  const sessionCookie = login.headers.get('set-cookie').split(';')[0]
  assert.notEqual(sessionCookie, cookie)

  const profile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: sessionCookie },
  })
  assert.equal(profile.status, 200)
  assert.equal((await profile.json()).user.id, 'customer-1')

  const alreadyVerifiedResend = await fetch(`${baseUrl}/api/auth/resend-verification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({}),
  })
  assert.equal(alreadyVerifiedResend.status, 202)
  assert.deepEqual(await alreadyVerifiedResend.json(), {
    message: 'If your account needs verification, instructions will be sent.',
  })

  foundUser = { ...foundUser, emailVerified: false }
  const unavailableResend = await fetch(`${baseUrl}/api/auth/resend-verification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({}),
  })
  assert.equal(unavailableResend.status, 503)
  assert.deepEqual(await unavailableResend.json(), {
    error: 'Verification email could not be sent. Please try again later.',
  })

  const pendingReset = await fetch(`${baseUrl}/api/auth/forgot-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ email: 'customer@example.com' }),
  })
  assert.equal(pendingReset.status, 503)
  assert.match((await pendingReset.json()).error, /pending SMTP configuration/)

  const resetToken = 'a'.repeat(64)
  const reset = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ token: resetToken, password: 'New Correct Password 123!' }),
  })
  assert.equal(reset.status, 200)
  assert.equal(resetFilter.passwordResetTokenHash.length, 64)
  assert.notEqual(resetFilter.passwordResetTokenHash, resetToken)
  assert.ok(resetFilter.passwordResetExpiresAt.$gt instanceof Date)
  assert.equal(resetUpdate.$inc.sessionVersion, 1)

  const secondUse = await fetch(`${baseUrl}/api/auth/reset-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({ token: resetToken, password: 'Another Correct Password 123!' }),
  })
  assert.equal(secondUse.status, 400)

  foundUser = { ...foundUser, sessionVersion: 1 }
  const invalidatedProfile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: sessionCookie },
  })
  assert.equal(invalidatedProfile.status, 401)

  const logoutCsrf = await fetch(`${baseUrl}/api/auth/csrf`)
  const logoutCookie = logoutCsrf.headers.get('set-cookie').split(';')[0]
  const logoutCsrfToken = (await logoutCsrf.json()).csrfToken
  const logout = await fetch(`${baseUrl}/api/auth/logout`, {
    method: 'POST',
    headers: { Cookie: logoutCookie, 'X-CSRF-Token': logoutCsrfToken },
  })
  assert.equal(logout.status, 204)
  const loggedOutProfile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: logoutCookie },
  })
  assert.equal(loggedOutProfile.status, 401)

  const authzResponse = {
    statusCode: null,
    status(code) {
      this.statusCode = code
      return this
    },
    json() {},
  }
  requireAdmin(
    { user: { role: 'customer' } },
    authzResponse,
    () => assert.fail('Customer must not pass admin authorization.'),
  )
  assert.equal(authzResponse.statusCode, 403)

  let adminAuthorized = false
  requireAdmin(
    { user: { role: 'admin' } },
    authzResponse,
    () => { adminAuthorized = true },
  )
  assert.equal(adminAuthorized, true)

  let customerAuthorized = false
  requireCustomer(
    { user: { role: 'customer' } },
    authzResponse,
    () => { customerAuthorized = true },
  )
  assert.equal(customerAuthorized, true)
})

test('authentication stays unavailable instead of using an in-memory production session store', async () => {
  const unavailableServer = createApp().listen(0)
  await new Promise((resolve) => unavailableServer.once('listening', resolve))

  try {
    const response = await fetch(
      `http://127.0.0.1:${unavailableServer.address().port}/api/auth/csrf`,
    )
    assert.equal(response.status, 503)
  } finally {
    await new Promise((resolve, reject) => {
      unavailableServer.close((error) => error ? reject(error) : resolve())
    })
  }
})
