import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import nodemailer from 'nodemailer'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-email-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.SMTP_HOST = 'smtp.example.com'
process.env.SMTP_PORT = '587'
process.env.SMTP_SECURE = 'false'
process.env.SMTP_USER = 'smtp-test-user'
process.env.SMTP_PASSWORD = 'smtp-test-password'
process.env.SMTP_FROM = 'studio@example.com'

const sentMessages = []
nodemailer.createTransport = () => ({
  async sendMail(message) {
    sentMessages.push(message)
    return { messageId: 'test-message-id' }
  },
})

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

test('resend verification sends a one-time email and stores only its token hash', async (context) => {
  const passwordHash = await argon2.hash('Correct Horse Battery 123!', {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
  })
  let saveCount = 0
  const user = {
    id: 'customer-email-test',
    name: 'Test <Customer>',
    email: 'customer@example.com',
    phone: null,
    role: 'customer',
    accountStatus: 'active',
    emailVerified: false,
    sessionVersion: 0,
    passwordHash,
    createdAt: new Date(),
    async save() {
      saveCount += 1
    },
  }
  context.mock.method(User, 'findOne', () => ({ select: async () => user }))
  context.mock.method(User, 'findById', () => ({ select: async () => user }))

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
    body: JSON.stringify({
      email: user.email,
      password: 'Correct Horse Battery 123!',
    }),
  })
  assert.equal(loginResponse.status, 200)
  const loginBody = await loginResponse.json()
  const sessionCookie = loginResponse.headers.get('set-cookie').split(';')[0]

  const resendResponse = await fetch(`${baseUrl}/api/auth/resend-verification`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: sessionCookie,
      'X-CSRF-Token': loginBody.csrfToken,
    },
    body: JSON.stringify({}),
  })
  assert.equal(resendResponse.status, 202)
  assert.deepEqual(await resendResponse.json(), {
    message: 'If your account needs verification, instructions will be sent.',
  })
  assert.equal(saveCount, 1)
  assert.equal(sentMessages.length, 1)
  assert.equal(sentMessages[0].to, user.email)
  assert.match(sentMessages[0].html, /Test &lt;Customer&gt;/)

  const verificationUrl = new URL(sentMessages[0].text.match(/https?:\/\/\S+/)[0])
  assert.equal(verificationUrl.origin, 'http://localhost:5173')
  assert.equal(verificationUrl.pathname, '/verify-email')
  const token = verificationUrl.searchParams.get('token')
  assert.match(token, /^[a-f0-9]{64}$/)
  assert.equal(
    user.emailVerificationTokenHash,
    createHash('sha256').update(token).digest('hex'),
  )
  assert.notEqual(user.emailVerificationTokenHash, token)
  assert.ok(
    user.emailVerificationExpiresAt.getTime() >= Date.now() + 24 * 60 * 60 * 1000 - 1000,
  )
})
