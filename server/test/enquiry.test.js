import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import nodemailer from 'nodemailer'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-enquiry-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.SMTP_HOST = 'smtp.example.test'
process.env.SMTP_PORT = '587'
process.env.SMTP_SECURE = 'false'
process.env.SMTP_USER = 'smtp-user'
process.env.SMTP_PASSWORD = 'smtp-password'
process.env.SMTP_FROM = 'studio@example.test'
process.env.ADMIN_NOTIFICATION_EMAIL = 'admin@example.test'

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
  { default: Customer },
  { default: Admin },
  { default: Enquiry },
  { createApp },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/User.js'),
  import('../src/models/Customer.js'),
  import('../src/models/Admin.js'),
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

const validSubmission = {
  fullName: 'Taylor Customer',
  email: 'TAYLOR@example.com',
  phone: '98765-43210',
  businessName: 'Taylor Studio',
  websiteType: 'Business Website Development',
  budget: 'I would like to discuss this',
  projectDetails: 'I need a new website for my growing business.',
}

async function submit(body) {
  return fetch(`${baseUrl}/api/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function queryResult(value) {
  return { select: async () => value }
}

test('customer and admin models scope the existing users collection by role', async () => {
  assert.equal(Customer.collection.name, User.collection.name)
  assert.equal(Admin.collection.name, User.collection.name)
  assert.equal(Enquiry.collection.name, 'enquiries')
  assert.equal(Customer.find({}).getFilter().role, 'customer')
  assert.equal(Admin.find({}).getFilter().role, 'admin')

  const customer = new Customer({
    name: 'Model Customer',
    email: 'customer@example.com',
    passwordHash: '$argon2id$test',
  })
  const admin = new Admin({
    name: 'Model Admin',
    email: 'admin@example.com',
    passwordHash: '$argon2id$test',
  })
  assert.equal(customer.role, 'customer')
  assert.equal(admin.role, 'admin')
  await Promise.all([customer.validate(), admin.validate()])

  const [dedupeIndex] = Enquiry.schema.indexes()
    .filter(([fields]) => fields.deduplicationKey === 1)
  assert.ok(dedupeIndex)
  assert.equal(dedupeIndex[1].unique, true)
  assert.equal(dedupeIndex[1].sparse, true)
})

test('public enquiry submission validates, deduplicates, traps bots, and rate-limits', async (context) => {
  const savedEnquiries = []
  context.mock.method(Enquiry, 'findOne', (filter) => {
    assert.match(filter.deduplicationKey, /^[a-f0-9]{64}$/)
    const existing = savedEnquiries.find(
      (enquiry) => enquiry.deduplicationKey === filter.deduplicationKey,
    )
    return queryResult(existing || null)
  })
  context.mock.method(Enquiry, 'create', async (submission) => {
    const created = {
      ...submission,
      id: submission._id.toString(),
      createdAt: new Date(),
    }
    savedEnquiries.push(created)
    return created
  })
  context.mock.method(Enquiry, 'updateOne', async (filter) => {
    const enquiry = savedEnquiries.find(
      (item) => item._id.toString() === filter._id.toString(),
    )
    if (
      enquiry &&
      enquiry.deduplicationKey === filter.deduplicationKey &&
      enquiry.createdAt <= filter.createdAt.$lte
    ) {
      delete enquiry.deduplicationKey
      return { matchedCount: 1, modifiedCount: 1 }
    }
    return { matchedCount: 0, modifiedCount: 0 }
  })

  const created = await submit(validSubmission)
  assert.equal(created.status, 202)
  const createdBody = await created.json()
  assert.equal(createdBody.message, 'A verification code has been sent to your email.')
  assert.match(createdBody.enquiryId, /^[a-f\d]{24}$/i)
  assert.equal(createdBody.resendAfterSeconds, 60)
  assert.equal(savedEnquiries.length, 1)
  assert.equal(savedEnquiries[0].customer, null)
  assert.equal(savedEnquiries[0].name, 'Taylor Customer')
  assert.equal(savedEnquiries[0].email, 'taylor@example.com')
  assert.equal(savedEnquiries[0].phone, '9876543210')
  assert.equal(savedEnquiries[0].businessName, 'Taylor Studio')
  assert.equal(savedEnquiries[0].projectType, 'Business Website Development')
  assert.equal(savedEnquiries[0].projectDescription, validSubmission.projectDetails)
  assert.equal(savedEnquiries[0].status, 'pending_verification')
  assert.equal(savedEnquiries[0].emailVerified, false)
  assert.match(savedEnquiries[0].deduplicationKey, /^[a-f0-9]{64}$/)
  assert.match(savedEnquiries[0].emailVerificationOtpHash, /^[a-f0-9]{64}$/)
  assert.equal(sentMessages.length, 1)
  assert.equal(sentMessages[0].to, 'taylor@example.com')

  const duplicate = await submit({
    ...validSubmission,
    email: 'taylor@example.com',
    phone: '9876543210',
  })
  assert.equal(duplicate.status, 409)
  assert.equal(
    (await duplicate.json()).error,
    'Your enquiry has already been received. Our team will contact you soon.',
  )
  assert.equal(savedEnquiries.length, 1)
  assert.equal(sentMessages.length, 1)

  savedEnquiries[0].createdAt = new Date(Date.now() - 5 * 60 * 1000 - 1)
  const afterWindow = await submit({
    ...validSubmission,
    email: 'taylor@example.com',
    phone: '9876543210',
  })
  assert.equal(afterWindow.status, 202)
  assert.equal(savedEnquiries.length, 2)
  assert.equal(savedEnquiries[0].deduplicationKey, undefined)
  assert.equal(savedEnquiries[1].email, savedEnquiries[0].email)
  assert.equal(savedEnquiries[1].phone, savedEnquiries[0].phone)
  assert.equal(sentMessages.length, 2)

  const honeypot = await submit({ ...validSubmission, website: 'https://spam.example' })
  assert.equal(honeypot.status, 202)
  assert.equal(savedEnquiries.length, 2)

  const invalid = await submit({ ...validSubmission, phone: '98765abc10' })
  assert.equal(invalid.status, 400)
  assert.equal(savedEnquiries.length, 2)

  const rateLimited = await submit({
    ...validSubmission,
    projectDetails: 'One more request after the configured limit.',
  })
  assert.equal(rateLimited.status, 429)
  assert.equal(savedEnquiries.length, 2)
})
