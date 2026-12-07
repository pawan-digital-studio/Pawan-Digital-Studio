import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import nodemailer from 'nodemailer'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-enquiry-email-admin-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.SMTP_HOST = 'smtp.example.test'
process.env.SMTP_PORT = '587'
process.env.SMTP_SECURE = 'false'
process.env.SMTP_USER = 'smtp-user'
process.env.SMTP_PASSWORD = 'smtp-password'
process.env.SMTP_FROM = 'studio@example.test'
process.env.ADMIN_NOTIFICATION_EMAIL = ''

let sendMailCalls = 0
nodemailer.createTransport = () => ({
  async sendMail() {
    sendMailCalls += 1
  },
})

const [
  { default: session },
  { default: mongoose },
  { default: Enquiry },
  { createApp },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/Enquiry.js'),
  import('../src/app.js'),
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

test('enquiries remain unavailable until an admin notification recipient is configured', async (context) => {
  let createdCount = 0
  context.mock.method(Enquiry, 'findOne', () => ({
    select: async () => null,
  }))
  context.mock.method(Enquiry, 'create', async () => {
    createdCount += 1
  })

  const response = await fetch(`${baseUrl}/api/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'Taylor Customer',
      email: 'taylor@example.com',
      phone: '9876543210',
      businessName: 'Taylor Studio',
      websiteType: 'Business Website Development',
      budget: 'I would like to discuss this',
      projectDetails: 'I need a new website for my growing business.',
    }),
  })

  assert.equal(response.status, 503)
  assert.deepEqual(await response.json(), {
    error: 'Email verification is temporarily unavailable.',
  })
  assert.equal(createdCount, 0)
  assert.equal(sendMailCalls, 0)
})
