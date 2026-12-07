import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import nodemailer from 'nodemailer'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-enquiry-persistence-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.SMTP_HOST = 'smtp.example.test'
process.env.SMTP_PORT = '587'
process.env.SMTP_SECURE = 'false'
process.env.SMTP_USER = 'smtp-user'
process.env.SMTP_PASSWORD = 'smtp-password'
process.env.SMTP_FROM = 'studio@example.test'
process.env.ADMIN_NOTIFICATION_EMAIL = 'admin@example.test'

let emailAttempts = 0
let rejectEmailDelivery = true
nodemailer.createTransport = () => ({
  async sendMail() {
    emailAttempts += 1
    if (rejectEmailDelivery) {
      throw new Error('Email must not be sent when persistence is unconfirmed.')
    }
    return { messageId: 'test-message-id' }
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

const submission = {
  fullName: 'Taylor Customer',
  email: 'taylor@example.com',
  phone: '9876543210',
  businessName: 'Taylor Studio',
  websiteType: 'Business Website Development',
  budget: 'I would like to discuss this',
  projectDetails: 'I need a new website for my growing business.',
}

function queryResult(value) {
  return { select: async () => value }
}

async function submit() {
  return fetch(`${baseUrl}/api/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(submission),
  })
}

test('submission does not return success when a database write cannot be confirmed', async (context) => {
  let lookupCount = 0
  context.mock.method(Enquiry, 'findOne', () => {
    lookupCount += 1
    return queryResult(null)
  })
  context.mock.method(Enquiry, 'create', async () => {
    if (lookupCount === 1) {
      throw Object.assign(new Error('Database write failed.'), { code: 'EWRITE' })
    }
    throw Object.assign(new Error('Duplicate key error.'), {
      code: 11000,
      keyPattern: { deduplicationKey: 1 },
    })
  })

  const writeFailure = await submit()
  assert.equal(writeFailure.status, 500)
  assert.equal((await writeFailure.json()).error, 'Internal server error.')

  const unconfirmedDuplicate = await submit()
  assert.equal(unconfirmedDuplicate.status, 503)
  assert.equal(
    (await unconfirmedDuplicate.json()).error,
    'Enquiry service is temporarily unavailable.',
  )
  assert.equal(emailAttempts, 0)
})

test('simultaneous identical submissions create one enquiry and return the duplicate message', async (context) => {
  const savedEnquiries = []
  let initialLookups = 0
  rejectEmailDelivery = false
  context.mock.method(Enquiry, 'findOne', (filter) => {
    if (initialLookups < 2) {
      initialLookups += 1
      return queryResult(null)
    }
    return queryResult(
      savedEnquiries.find((enquiry) => enquiry.deduplicationKey === filter.deduplicationKey) || null,
    )
  })
  context.mock.method(Enquiry, 'create', async (submissionData) => {
    const duplicate = savedEnquiries.find(
      (enquiry) => enquiry.deduplicationKey === submissionData.deduplicationKey,
    )
    if (duplicate) {
      throw Object.assign(new Error('Duplicate key error.'), {
        code: 11000,
        keyPattern: { deduplicationKey: 1 },
      })
    }

    const enquiry = {
      ...submissionData,
      createdAt: new Date(),
      id: submissionData._id.toString(),
    }
    savedEnquiries.push(enquiry)
    return enquiry
  })

  const [first, second] = await Promise.all([submit(), submit()])
  const responses = [first, second]
  assert.deepEqual(responses.map((response) => response.status).sort(), [202, 409])
  const duplicateResponse = responses.find((response) => response.status === 409)
  assert.equal(
    (await duplicateResponse.json()).error,
    'Your enquiry has already been received. Our team will contact you soon.',
  )
  assert.equal(savedEnquiries.length, 1)
  assert.equal(emailAttempts, 1)
})
