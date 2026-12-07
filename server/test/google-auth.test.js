import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-google-auth-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.GOOGLE_CLIENT_ID = 'test-google-client-id.apps.googleusercontent.com'
process.env.TOTP_ENCRYPTION_KEY = 'ab'.repeat(32)

const [
  { default: session },
  { default: mongoose },
  { default: User },
  { default: Customer },
  { createApp },
  { OAuth2Client },
  { generate, generateSecret },
  { encryptTotpSecret },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/User.js'),
  import('../src/models/Customer.js'),
  import('../src/app.js'),
  import('google-auth-library'),
  import('otplib'),
  import('../src/security/twoFactor.js'),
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
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
  mongoose.connection.readyState = previousReadyState
})

test('Google sign-in verifies claims, requires CSRF, creates customer sessions, and rejects invalid audience', async (context) => {
  let claims = {
    iss: 'https://accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    exp: String(Math.floor(Date.now() / 1000) + 300),
    email_verified: 'true',
    sub: 'google-subject-123',
    email: 'new.customer@gmail.com',
    name: 'New Customer',
  }
  context.mock.method(OAuth2Client.prototype, 'verifyIdToken', async ({ audience }) => {
    assert.equal(audience, process.env.GOOGLE_CLIENT_ID)
    return { getPayload: () => claims }
  })

  let createdAccount
  let persistedAccount
  context.mock.method(Customer, 'findOne', () => ({ select: async () => null }))
  const insertOne = context.mock.method(Customer.collection, 'insertOne', async (document) => {
    createdAccount = document
    persistedAccount = {
      id: document._id.toString(),
      name: document.name,
      email: document.email,
      role: document.role,
      accountStatus: document.accountStatus,
      emailVerified: document.emailVerified,
      emailVerifiedAt: document.emailVerifiedAt,
      sessionVersion: document.sessionVersion,
      createdAt: document.createdAt,
    }
    return { acknowledged: true, insertedId: document._id }
  })
  context.mock.method(User, 'findById', () => ({ select: async () => persistedAccount }))

  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const csrfCookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const request = (token, headers = {}) => fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: csrfCookie,
      'X-CSRF-Token': csrfToken,
      ...headers,
    },
    body: JSON.stringify({ credential: token }),
  })

  const missingCsrf = await request('signed-google-token', { 'X-CSRF-Token': '' })
  assert.equal(missingCsrf.status, 403)

  claims = { ...claims, aud: 'attacker-client-id' }
  const invalidAudience = await request('signed-google-token')
  assert.equal(invalidAudience.status, 401)
  assert.equal(createdAccount, undefined)

  claims = { ...claims, aud: process.env.GOOGLE_CLIENT_ID, email_verified: 'false' }
  const unverifiedEmail = await request('signed-google-token')
  assert.equal(unverifiedEmail.status, 401)
  assert.equal(createdAccount, undefined)

  claims = { ...claims, email_verified: 'true', exp: String(Math.floor(Date.now() / 1000) - 60) }
  const expiredCredential = await request('signed-google-token')
  assert.equal(expiredCredential.status, 401)
  assert.equal(createdAccount, undefined)

  claims = { ...claims, exp: String(Math.floor(Date.now() / 1000) + 300), iss: 'https://attacker.example' }
  const invalidIssuer = await request('signed-google-token')
  assert.equal(invalidIssuer.status, 401)
  assert.equal(createdAccount, undefined)

  claims = { ...claims, iss: 'https://accounts.google.com' }
  claims = { ...claims, email: 'x@gmail.com', name: '' }
  const login = await request('signed-google-token')
  assert.equal(login.status, 200)
  const body = await login.json()
  assert.equal(body.user.id, persistedAccount.id)
  assert.equal(Customer.modelName, 'Customer')
  assert.equal(body.user.role, 'customer')
  assert.equal(createdAccount.name, 'Google Customer')
  assert.equal(createdAccount.email, 'x@gmail.com')
  assert.equal(body.user.emailVerified, true)
  assert.equal(Object.hasOwn(body.user, 'passwordHash'), false)
  assert.equal(createdAccount.role, 'customer')
  assert.equal(createdAccount.emailVerified, true)
  assert.match(createdAccount.passwordHash, /^\$argon2id\$/)
  assert.equal(insertOne.mock.callCount(), 1)
  assert.notEqual(login.headers.get('set-cookie').split(';')[0], csrfCookie)

  const profile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: login.headers.get('set-cookie').split(';')[0] },
  })
  assert.equal(profile.status, 200)
})

test('Google sign-in reuses an existing account and keeps its two-factor challenge', async (context) => {
  const account = {
    id: 'existing-google-customer',
    name: 'Existing Customer',
    email: 'existing.customer@gmail.com',
    role: 'customer',
    accountStatus: 'active',
    emailVerified: true,
    emailVerifiedAt: new Date(),
    sessionVersion: 4,
    twoFactorEnabledAt: null,
    createdAt: new Date(),
  }
  const claims = {
    iss: 'https://accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    exp: String(Math.floor(Date.now() / 1000) + 300),
    email_verified: true,
    sub: 'existing-google-subject',
    email: account.email,
    name: account.name,
  }
  context.mock.method(OAuth2Client.prototype, 'verifyIdToken', async ({ audience }) => {
    assert.equal(audience, process.env.GOOGLE_CLIENT_ID)
    return { getPayload: () => claims }
  })
  const findOne = context.mock.method(Customer, 'findOne', () => ({ select: async () => account }))
  context.mock.method(User, 'findById', () => ({ select: async () => account }))
  context.mock.method(User, 'findOneAndUpdate', async (_filter, update) => ({
    ...account,
    ...update.$set,
  }))
  const create = context.mock.method(Customer, 'create', async () => {
    throw new Error('Existing Google account must not be recreated.')
  })

  async function googleRequest() {
    const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
    const csrfCookie = csrfResponse.headers.get('set-cookie').split(';')[0]
    const { csrfToken } = await csrfResponse.json()
    const response = await fetch(`${baseUrl}/api/auth/google`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: csrfCookie,
        'X-CSRF-Token': csrfToken,
      },
      body: JSON.stringify({ credential: 'signed-google-token' }),
    })
    return { csrfCookie, response }
  }

  const { csrfCookie, response: login } = await googleRequest()
  assert.equal(login.status, 200)
  const loginBody = await login.json()
  assert.equal(loginBody.user.id, account.id)
  assert.notEqual(login.headers.get('set-cookie').split(';')[0], csrfCookie)

  account.twoFactorEnabledAt = new Date()
  const totpSecret = generateSecret()
  account.twoFactorSecretEncrypted = encryptTotpSecret(
    totpSecret,
    Buffer.from(process.env.TOTP_ENCRYPTION_KEY, 'hex'),
  )
  const { response: twoFactorLogin } = await googleRequest()
  assert.equal(twoFactorLogin.status, 202)
  assert.deepEqual(await twoFactorLogin.json(), { requiresTwoFactor: true })
  assert.equal(findOne.mock.callCount(), 2)
  assert.equal(create.mock.callCount(), 0)

  const pendingCookie = twoFactorLogin.headers.get('set-cookie').split(';')[0]
  const pendingCsrfResponse = await fetch(`${baseUrl}/api/auth/csrf`, {
    headers: { Cookie: pendingCookie },
  })
  const pendingCsrf = await pendingCsrfResponse.json()
  const code = await generate({ secret: totpSecret })
  const completedLogin = await fetch(`${baseUrl}/api/auth/2fa/verify-login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: pendingCookie,
      'X-CSRF-Token': pendingCsrf.csrfToken,
    },
    body: JSON.stringify({ code }),
  })
  assert.equal(completedLogin.status, 200)
  assert.equal((await completedLogin.json()).user.id, account.id)
  assert.notEqual(completedLogin.headers.get('set-cookie').split(';')[0], pendingCookie)
})

test('Google registration resolves a duplicate-key race to the existing verified customer', async (context) => {
  const account = {
    id: 'existing-after-race',
    name: 'Existing Customer',
    email: 'race.customer@gmail.com',
    role: 'customer',
    accountStatus: 'active',
    emailVerified: true,
    emailVerifiedAt: new Date(),
    sessionVersion: 2,
    twoFactorEnabledAt: null,
    createdAt: new Date(),
  }
  const claims = {
    iss: 'accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    exp: String(Math.floor(Date.now() / 1000) + 300),
    email_verified: true,
    sub: 'race-google-subject',
    email: account.email,
    name: account.name,
  }
  context.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({
    getPayload: () => claims,
  }))

  let lookupCount = 0
  context.mock.method(Customer, 'findOne', () => ({
    select: async () => {
      lookupCount += 1
      return lookupCount === 1 ? null : account
    },
  }))
  const duplicateKey = Object.assign(new Error('duplicate key'), { code: 11000 })
  const create = context.mock.method(Customer, 'create', async () => { throw duplicateKey })

  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const login = await fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ credential: 'signed-google-token' }),
  })

  assert.equal(login.status, 200)
  assert.equal((await login.json()).user.id, account.id)
  assert.equal(create.mock.callCount(), 1)
  assert.equal(lookupCount, 2)
})

test('Google sign-in never promotes an existing privileged account to a Google session', async (context) => {
  const claims = {
    iss: 'https://accounts.google.com',
    aud: process.env.GOOGLE_CLIENT_ID,
    exp: String(Math.floor(Date.now() / 1000) + 300),
    email_verified: true,
    sub: 'privileged-google-subject',
    email: 'admin@example.com',
    name: 'Studio Admin',
  }
  context.mock.method(OAuth2Client.prototype, 'verifyIdToken', async () => ({
    getPayload: () => claims,
  }))
  const customerLookup = context.mock.method(Customer, 'findOne', () => ({
    select: async () => null,
  }))
  const baseUserLookup = context.mock.method(User, 'findOne', () => {
    assert.fail('Google authentication must only look up customer accounts.')
  })
  context.mock.method(Customer, 'create', async () => {
    throw Object.assign(new Error('duplicate key'), { code: 11000 })
  })

  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const cookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const response = await fetch(`${baseUrl}/api/auth/google`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ credential: 'signed-google-token' }),
  })

  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'This account is unavailable.' })
  assert.equal(customerLookup.mock.callCount(), 2)
  assert.equal(baseUserLookup.mock.callCount(), 0)
})
