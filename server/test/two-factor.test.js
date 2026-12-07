import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-two-factor-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.TOTP_ENCRYPTION_KEY = 'ab'.repeat(32)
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
  { generate },
  { decryptTotpSecret },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/User.js'),
  import('../src/app.js'),
  import('argon2'),
  import('otplib').then((module) => ({ generate: module.generate })),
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
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve())
  })
  mongoose.connection.readyState = previousReadyState
})

function cookieFrom(response) {
  return response.headers.get('set-cookie').split(';')[0]
}

async function getCsrf(cookie) {
  const response = await fetch(`${baseUrl}/api/auth/csrf`, {
    headers: cookie ? { Cookie: cookie } : {},
  })
  assert.equal(response.status, 200)
  return (await response.json()).csrfToken
}

async function post(path, cookie, csrfToken, body) {
  return fetch(`${baseUrl}/api/auth${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify(body),
  })
}

function differentCode(code) {
  return String((Number(code) + 1) % 1_000_000).padStart(6, '0')
}

test('2FA enrollment, pending login, recovery codes, disable, expiry, and limits', async (context) => {
  const password = 'Correct Horse Battery 123!'
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
  })
  const user = {
    _id: 'two-factor-user',
    id: 'two-factor-user',
    name: 'Two Factor Customer',
    email: 'two-factor@example.com',
    phone: null,
    role: 'customer',
    accountStatus: 'active',
    emailVerified: true,
    themePreference: 'system',
    sessionVersion: 0,
    passwordHash,
    twoFactorEnabledAt: null,
    createdAt: new Date(),
    async save() {},
  }

  context.mock.method(User, 'findOne', () => ({ select: async () => user }))
  context.mock.method(User, 'findById', () => ({ select: async () => user }))
  context.mock.method(User, 'findOneAndUpdate', async (filter, update) => {
    if (update.$set?.twoFactorRecoveryCodeHashes) {
      Object.assign(user, update.$set)
      for (const field of Object.keys(update.$unset || {})) delete user[field]
      return user
    }

    if (update.$set?.twoFactorLastUsedTimeStep !== undefined) {
      if (user.twoFactorLastUsedTimeStep >= update.$set.twoFactorLastUsedTimeStep) {
        return null
      }
      user.twoFactorLastUsedTimeStep = update.$set.twoFactorLastUsedTimeStep
      return user
    }

    const recoveryCodeHash = filter.twoFactorRecoveryCodeHashes
    if (
      update.$pull?.twoFactorRecoveryCodeHashes === recoveryCodeHash &&
      user.twoFactorRecoveryCodeHashes?.includes(recoveryCodeHash)
    ) {
      user.twoFactorRecoveryCodeHashes = user.twoFactorRecoveryCodeHashes
        .filter((storedHash) => storedHash !== recoveryCodeHash)
      return user
    }
    return null
  })
  context.mock.method(User, 'updateOne', async (filter, update) => {
    Object.assign(user, update.$set || {})
    for (const field of Object.keys(update.$unset || {})) delete user[field]
    return { modifiedCount: 1 }
  })

  const initialCsrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const initialCookie = cookieFrom(initialCsrfResponse)
  const initialCsrfToken = (await initialCsrfResponse.json()).csrfToken
  const initialLogin = await post('/login', initialCookie, initialCsrfToken, {
    email: user.email,
    password,
  })
  assert.equal(initialLogin.status, 200)
  const initialLoginBody = await initialLogin.json()
  let userCookie = cookieFrom(initialLogin)
  let userCsrf = initialLoginBody.csrfToken
  const secondSessionCsrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const secondSessionInitialCookie = cookieFrom(secondSessionCsrfResponse)
  const secondSessionInitialCsrf = (await secondSessionCsrfResponse.json()).csrfToken
  const secondSessionLogin = await post(
    '/login',
    secondSessionInitialCookie,
    secondSessionInitialCsrf,
    { email: user.email, password },
  )
  assert.equal(secondSessionLogin.status, 200)
  const secondSessionLoginBody = await secondSessionLogin.json()
  const secondSessionCookie = cookieFrom(secondSessionLogin)
  const secondSessionToken = secondSessionLoginBody.csrfToken

  const statusResponse = await fetch(`${baseUrl}/api/auth/2fa/status`, {
    headers: { Cookie: userCookie },
  })
  assert.equal(statusResponse.status, 200)
  assert.deepEqual(await statusResponse.json(), { enabled: false, enabledAt: null })

  const expiredSetupResponse = await post('/2fa/setup', userCookie, userCsrf, {})
  assert.equal(expiredSetupResponse.status, 200)
  const expiredSetup = await expiredSetupResponse.json()
  assert.match(expiredSetup.qrCodeDataUrl, /^data:image\/png;base64,/)
  assert.match(expiredSetup.manualKey, /^[A-Z2-7]+$/)
  user.twoFactorSetupExpiresAt = new Date(Date.now() - 1)
  const expiredCode = await generate({ secret: expiredSetup.manualKey })
  const expiredActivation = await post('/2fa/enable', userCookie, userCsrf, {
    code: expiredCode,
  })
  assert.equal(expiredActivation.status, 400)
  assert.equal(user.twoFactorSetupSecretEncrypted, undefined)

  const setupResponse = await post('/2fa/setup', userCookie, userCsrf, {})
  assert.equal(setupResponse.status, 200)
  const setup = await setupResponse.json()
  assert.notEqual(setup.manualKey, expiredSetup.manualKey)
  const validActivationCode = await generate({ secret: setup.manualKey })
  const invalidActivation = await post('/2fa/enable', userCookie, userCsrf, {
    code: differentCode(validActivationCode),
  })
  assert.equal(invalidActivation.status, 401)

  const activationResponse = await post('/2fa/enable', userCookie, userCsrf, {
    code: validActivationCode,
  })
  assert.equal(activationResponse.status, 200)
  const activation = await activationResponse.json()
  assert.equal(activation.enabled, true)
  assert.equal(activation.recoveryCodes.length, 10)
  assert.equal(Object.hasOwn(activation, 'manualKey'), false)
  assert.equal(Object.hasOwn(activation, 'qrCodeDataUrl'), false)
  assert.notEqual(user.twoFactorSecretEncrypted, setup.manualKey)
  assert.equal(
    decryptTotpSecret(user.twoFactorSecretEncrypted, Buffer.from(process.env.TOTP_ENCRYPTION_KEY, 'hex')),
    setup.manualKey,
  )
  assert.equal(user.twoFactorRecoveryCodeHashes.length, 10)
  assert.ok(user.twoFactorRecoveryCodeHashes.every((hash) => /^[a-f0-9]{64}$/.test(hash)))
  assert.ok(user.twoFactorRecoveryCodeHashes.every((hash) => !activation.recoveryCodes.includes(hash)))
  assert.equal(user.twoFactorSetupSecretEncrypted, undefined)
  assert.equal(user.twoFactorSetupExpiresAt, undefined)

  const profileResponse = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: userCookie },
  })
  const profileBody = await profileResponse.json()
  assert.equal(profileResponse.status, 200)
  for (const field of [
    'twoFactorSecretEncrypted',
    'twoFactorSetupSecretEncrypted',
    'twoFactorRecoveryCodeHashes',
    'passwordHash',
    'sessionVersion',
  ]) {
    assert.equal(Object.hasOwn(profileBody.user, field), false)
  }

  const startTotpLogin = await post('/login', userCookie, userCsrf, {
    email: user.email,
    password,
  })
  assert.equal(startTotpLogin.status, 202)
  assert.deepEqual(await startTotpLogin.json(), { requiresTwoFactor: true })
  let pendingCookie = cookieFrom(startTotpLogin)
  let pendingCsrf = await getCsrf(pendingCookie)
  const pendingProfile = await fetch(`${baseUrl}/api/auth/me`, {
    headers: { Cookie: pendingCookie },
  })
  assert.equal(pendingProfile.status, 401)
  user.twoFactorLastUsedTimeStep = Math.floor(Date.now() / 30_000) - 1
  const loginTotpCode = await generate({ secret: setup.manualKey })
  const verifiedTotpLogin = await post('/2fa/verify-login', pendingCookie, pendingCsrf, {
    code: loginTotpCode,
  })
  assert.equal(verifiedTotpLogin.status, 200)
  let verifiedLoginBody = await verifiedTotpLogin.json()
  userCookie = cookieFrom(verifiedTotpLogin)
  userCsrf = verifiedLoginBody.csrfToken
  assert.equal(verifiedLoginBody.user.id, user.id)
  assert.equal(Object.hasOwn(verifiedLoginBody.user, 'twoFactorSecretEncrypted'), false)

  const startRecoveryLogin = await post('/login', userCookie, userCsrf, {
    email: user.email,
    password,
  })
  assert.equal(startRecoveryLogin.status, 202)
  pendingCookie = cookieFrom(startRecoveryLogin)
  pendingCsrf = await getCsrf(pendingCookie)
  const firstRecoveryCode = activation.recoveryCodes[0]
  const verifiedRecoveryLogin = await post(
    '/2fa/verify-login',
    pendingCookie,
    pendingCsrf,
    { code: firstRecoveryCode },
  )
  assert.equal(verifiedRecoveryLogin.status, 200)
  verifiedLoginBody = await verifiedRecoveryLogin.json()
  userCookie = cookieFrom(verifiedRecoveryLogin)
  userCsrf = verifiedLoginBody.csrfToken
  assert.equal(user.twoFactorRecoveryCodeHashes.length, 9)

  const startReuseLogin = await post('/login', userCookie, userCsrf, {
    email: user.email,
    password,
  })
  assert.equal(startReuseLogin.status, 202)
  pendingCookie = cookieFrom(startReuseLogin)
  pendingCsrf = await getCsrf(pendingCookie)
  const reusedRecoveryCode = await post(
    '/2fa/verify-login',
    pendingCookie,
    pendingCsrf,
    { code: firstRecoveryCode },
  )
  assert.equal(reusedRecoveryCode.status, 401)

  user.twoFactorLastUsedTimeStep = Math.floor(Date.now() / 30_000) - 1
  const replacementOtp = await generate({ secret: setup.manualKey })
  const completedLogin = await post('/2fa/verify-login', pendingCookie, pendingCsrf, {
    code: replacementOtp,
  })
  assert.equal(completedLogin.status, 200)
  verifiedLoginBody = await completedLogin.json()
  userCookie = cookieFrom(completedLogin)
  userCsrf = verifiedLoginBody.csrfToken

  user.twoFactorLastUsedTimeStep = Math.floor(Date.now() / 30_000) - 1
  const regenerationCode = await generate({ secret: setup.manualKey })
  const regenerationResponse = await post(
    '/2fa/recovery-codes',
    userCookie,
    userCsrf,
    { password, code: regenerationCode },
  )
  assert.equal(regenerationResponse.status, 200)
  const regeneratedCodes = (await regenerationResponse.json()).recoveryCodes
  assert.equal(regeneratedCodes.length, 10)
  assert.equal(user.twoFactorRecoveryCodeHashes.length, 10)
  assert.equal(user.twoFactorRecoveryCodeHashes.includes(
    activation.recoveryCodes[1].replace(/-/g, '').toLowerCase(),
  ), false)

  const invalidDisablePassword = await post('/2fa/disable', userCookie, userCsrf, {
    password: 'Incorrect password',
    code: regenerationCode,
  })
  assert.equal(invalidDisablePassword.status, 401)
  user.twoFactorLastUsedTimeStep = Math.floor(Date.now() / 30_000) - 1
  const disableCode = await generate({ secret: setup.manualKey })

  const rateLimitStart = await post('/login', userCookie, userCsrf, {
    email: user.email,
    password,
  })
  assert.equal(rateLimitStart.status, 202)
  const rateLimitCookie = cookieFrom(rateLimitStart)
  const rateLimitCsrf = await getCsrf(rateLimitCookie)
  const invalidLoginCode = differentCode(disableCode)
  const firstRateLimitAttempt = await post('/2fa/verify-login', rateLimitCookie, rateLimitCsrf, {
    code: invalidLoginCode,
  })
  assert.equal(firstRateLimitAttempt.status, 401)
  const limitedLoginAttempt = await post('/2fa/verify-login', rateLimitCookie, rateLimitCsrf, {
    code: invalidLoginCode,
  })
  assert.equal(limitedLoginAttempt.status, 429)

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const setupWhileEnabled = await post('/2fa/setup', secondSessionCookie, secondSessionToken, {})
    assert.equal(setupWhileEnabled.status, 409)
  }
  const limitedSetupAttempt = await post('/2fa/setup', secondSessionCookie, secondSessionToken, {})
  assert.equal(limitedSetupAttempt.status, 429)

  const disableResponse = await post('/2fa/disable', secondSessionCookie, secondSessionToken, {
    password,
    code: disableCode,
  })
  assert.equal(disableResponse.status, 200)
  assert.deepEqual(await disableResponse.json(), { enabled: false })
  assert.equal(user.twoFactorEnabledAt, null)
  assert.equal(user.twoFactorSecretEncrypted, undefined)
  assert.equal(user.twoFactorRecoveryCodeHashes, undefined)

  const disabledStatus = await fetch(`${baseUrl}/api/auth/2fa/status`, {
    headers: { Cookie: secondSessionCookie },
  })
  assert.equal(disabledStatus.status, 200)
  assert.deepEqual(await disabledStatus.json(), { enabled: false, enabledAt: null })

  const loginWithoutTwoFactor = await post('/login', secondSessionCookie, secondSessionToken, {
    email: user.email,
    password,
  })
  assert.equal(loginWithoutTwoFactor.status, 200)
})
