import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { after, before, test } from 'node:test'
import nodemailer from 'nodemailer'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-enquiry-email-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.SMTP_HOST = 'smtp.example.test'
process.env.SMTP_PORT = '587'
process.env.SMTP_SECURE = 'false'
process.env.SMTP_USER = 'smtp-user'
process.env.SMTP_PASSWORD = 'smtp-password'
process.env.SMTP_FROM = 'studio@example.test'
process.env.ADMIN_NOTIFICATION_EMAIL = 'admin@example.test'

const sentMessages = []
let failAdminDelivery = false
let failCustomerDelivery = false
nodemailer.createTransport = () => ({
  async sendMail(message) {
    if (message.to === process.env.ADMIN_NOTIFICATION_EMAIL && failAdminDelivery) {
      throw Object.assign(new Error('SMTP service unavailable'), { code: 'ESOCKET' })
    }
    if (message.to === 'taylor@example.com' && failCustomerDelivery) {
      throw Object.assign(new Error('SMTP service unavailable'), { code: 'ESOCKET' })
    }
    sentMessages.push(message)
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

const baseSubmission = {
  fullName: 'Taylor <Customer>',
  email: 'TAYLOR@example.com',
  phone: '9876543210',
  businessName: 'Taylor Studio',
  websiteType: 'Business Website Development',
  budget: 'I would like to discuss this',
  projectDetails: 'I need a new website for my growing business.',
}

function queryResult(value) {
  return {
    select: async () => value,
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject)
    },
  }
}

function idString(value) {
  return value?.toString()
}

function getOtp(message) {
  const match = message.text.match(/code is (\d{6})/)
  assert.ok(match, 'verification email should contain a six-digit code')
  return match[1]
}

function differentOtp(otp) {
  return String((Number(otp) + 1) % 1_000_000).padStart(6, '0')
}

async function post(path, body) {
  return fetch(`${baseUrl}/api/enquiries${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

test('enquiry email OTP lifecycle and verified-only admin notification', async (context) => {
  const savedEnquiries = []
  context.mock.method(Enquiry, 'findOne', (filter) => queryResult(
    savedEnquiries.find((enquiry) => enquiry.deduplicationKey === filter.deduplicationKey) || null,
  ))
  context.mock.method(Enquiry, 'findById', (id) => queryResult(
    savedEnquiries.find((enquiry) => idString(enquiry._id) === idString(id)) || null,
  ))
  context.mock.method(Enquiry, 'create', async (submission) => {
    const enquiry = { ...submission, id: idString(submission._id) }
    savedEnquiries.push(enquiry)
    return enquiry
  })
  context.mock.method(Enquiry, 'findOneAndUpdate', (filter, update) => {
    const enquiry = savedEnquiries.find((item) => idString(item._id) === idString(filter._id))
    if (!enquiry || enquiry.emailVerified) return queryResult(null)

    if (update.$inc?.emailVerificationResendCount) {
      const availableAt = enquiry.emailVerificationResendAvailableAt
      if (
        (enquiry.emailVerificationResendCount || 0) >= 3 ||
        (availableAt && new Date(availableAt).getTime() > Date.now())
      ) {
        return queryResult(null)
      }
      Object.assign(enquiry, update.$set)
      enquiry.emailVerificationResendCount =
        (enquiry.emailVerificationResendCount || 0) + update.$inc.emailVerificationResendCount
      return queryResult(enquiry)
    }

    if (update.$set?.emailVerified === true) {
      const expiresAt = new Date(enquiry.emailVerificationOtpExpiresAt).getTime()
      if (
        enquiry.emailVerificationOtpHash !== filter.emailVerificationOtpHash ||
        expiresAt <= new Date(filter.emailVerificationOtpExpiresAt.$gt).getTime() ||
        (enquiry.emailVerificationAttemptCount || 0) >= 5
      ) {
        return queryResult(null)
      }
      Object.assign(enquiry, update.$set)
      Object.keys(update.$unset).forEach((key) => delete enquiry[key])
      return queryResult(enquiry)
    }

    if (update.$inc?.emailVerificationAttemptCount) {
      const expiresAt = new Date(enquiry.emailVerificationOtpExpiresAt).getTime()
      if (
        !enquiry.emailVerificationOtpHash ||
        expiresAt <= new Date(filter.emailVerificationOtpExpiresAt.$gt).getTime() ||
        (enquiry.emailVerificationAttemptCount || 0) >= 5
      ) {
        return queryResult(null)
      }
      enquiry.emailVerificationAttemptCount =
        (enquiry.emailVerificationAttemptCount || 0) + update.$inc.emailVerificationAttemptCount
      return queryResult(enquiry)
    }

    return queryResult(null)
  })
  context.mock.method(Enquiry, 'updateOne', async (filter, update) => {
    const enquiry = savedEnquiries.find((item) => idString(item._id) === idString(filter._id))
    if (enquiry) Object.assign(enquiry, update.$set)
    return { modifiedCount: enquiry ? 1 : 0 }
  })

  const initialResponse = await post('/', baseSubmission)
  assert.equal(initialResponse.status, 202)
  const initialBody = await initialResponse.json()
  const primaryEnquiry = savedEnquiries[0]
  const initialOtp = getOtp(sentMessages[0])
  const expectedHash = createHmac('sha256', process.env.SESSION_SECRET)
    .update(`${initialBody.enquiryId}:${initialOtp}`)
    .digest('hex')

  assert.equal(initialBody.enquiryId, idString(primaryEnquiry._id))
  assert.equal(savedEnquiries.length, 1)
  assert.equal(savedEnquiries[0], primaryEnquiry)
  assert.equal(primaryEnquiry.status, 'pending_verification')
  assert.equal(primaryEnquiry.emailVerified, false)
  assert.equal(primaryEnquiry.emailVerificationOtpHash, expectedHash)
  assert.notEqual(primaryEnquiry.emailVerificationOtpHash, initialOtp)
  assert.equal(primaryEnquiry.emailVerificationOtpExpiresAt.getTime() - Date.now() <= 5 * 60 * 1000, true)
  assert.equal(sentMessages[0].to, 'taylor@example.com')
  assert.doesNotMatch(JSON.stringify(initialBody), new RegExp(initialOtp))

  const cooldownResponse = await post('/resend-otp', { enquiryId: initialBody.enquiryId })
  assert.equal(cooldownResponse.status, 429)
  assert.ok((await cooldownResponse.json()).retryAfterSeconds > 0)

  const invalidResponse = await post('/verify-email', {
    enquiryId: initialBody.enquiryId,
    otp: differentOtp(initialOtp),
  })
  assert.equal(invalidResponse.status, 400)
  assert.equal(primaryEnquiry.emailVerificationAttemptCount, 1)
  assert.equal(primaryEnquiry.emailVerified, false)

  primaryEnquiry.emailVerificationResendAvailableAt = new Date(Date.now() - 1000)
  const resendResponse = await post('/resend-otp', { enquiryId: initialBody.enquiryId })
  assert.equal(resendResponse.status, 202)
  const resentOtp = getOtp(sentMessages[1])
  assert.notEqual(resentOtp, initialOtp)
  assert.equal(primaryEnquiry.emailVerificationResendCount, 1)

  const oldOtpResponse = await post('/verify-email', {
    enquiryId: initialBody.enquiryId,
    otp: initialOtp,
  })
  assert.equal(oldOtpResponse.status, 400)

  const verifyResponse = await post('/verify-email', {
    enquiryId: initialBody.enquiryId,
    otp: resentOtp,
  })
  assert.equal(verifyResponse.status, 200)
  const verifyBody = await verifyResponse.json()
  assert.equal(verifyBody.emailVerified, true)
  assert.equal(verifyBody.notificationSent, true)
  assert.equal(savedEnquiries.length, 1)
  assert.equal(savedEnquiries[0], primaryEnquiry)
  assert.equal(idString(savedEnquiries[0]._id), initialBody.enquiryId)
  assert.equal(primaryEnquiry.status, 'new')
  assert.equal(primaryEnquiry.emailVerified, true)
  assert.ok(primaryEnquiry.emailVerifiedAt instanceof Date)
  assert.equal('emailVerificationOtpHash' in primaryEnquiry, false)
  assert.equal('emailVerificationOtpExpiresAt' in primaryEnquiry, false)
  assert.ok(primaryEnquiry.adminNotificationSentAt instanceof Date)
  const adminEmail = sentMessages.find((message) => message.to === 'admin@example.test')
  assert.ok(adminEmail)
  assert.match(adminEmail.html, /Taylor &lt;Customer&gt;/)
  assert.doesNotMatch(adminEmail.html, /Taylor <Customer>/)

  const reusedResponse = await post('/verify-email', {
    enquiryId: initialBody.enquiryId,
    otp: resentOtp,
  })
  assert.equal(reusedResponse.status, 400)

  const verifiedResend = await post('/resend-otp', { enquiryId: initialBody.enquiryId })
  assert.equal(verifiedResend.status, 202)
  assert.equal(sentMessages.length, 3)

  const expiredResponse = await post('/', {
    ...baseSubmission,
    projectDetails: 'This distinct enquiry will exercise expired OTP handling.',
  })
  assert.equal(expiredResponse.status, 202)
  const expiredBody = await expiredResponse.json()
  const expiredOtp = getOtp(sentMessages[3])
  const expiredEnquiry = savedEnquiries[1]
  expiredEnquiry.emailVerificationOtpExpiresAt = new Date(Date.now() - 1000)
  const expiredVerification = await post('/verify-email', {
    enquiryId: expiredBody.enquiryId,
    otp: expiredOtp,
  })
  assert.equal(expiredVerification.status, 400)
  assert.equal(expiredEnquiry.emailVerified, false)

  const failedAdminResponse = await post('/', {
    ...baseSubmission,
    projectDetails: 'This enquiry exercises admin email delivery failure.',
  })
  assert.equal(failedAdminResponse.status, 202)
  const failedAdminBody = await failedAdminResponse.json()
  const failedAdminOtp = getOtp(sentMessages[4])
  failAdminDelivery = true
  const failedAdminVerification = await post('/verify-email', {
    enquiryId: failedAdminBody.enquiryId,
    otp: failedAdminOtp,
  })
  failAdminDelivery = false
  assert.equal(failedAdminVerification.status, 200)
  const failedAdminResult = await failedAdminVerification.json()
  assert.equal(failedAdminResult.emailVerified, true)
  assert.equal(failedAdminResult.notificationSent, false)
  assert.match(failedAdminResult.message, /could not notify the studio/)
  assert.equal(savedEnquiries[2].emailVerified, true)
  assert.equal(Boolean(savedEnquiries[2].adminNotificationSentAt), false)

  const lockedResponse = await post('/', {
    ...baseSubmission,
    projectDetails: 'This enquiry exercises the maximum OTP attempt limit.',
  })
  assert.equal(lockedResponse.status, 202)
  const lockedBody = await lockedResponse.json()
  const lockedOtp = getOtp(sentMessages[5])
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const attemptResponse = await post('/verify-email', {
      enquiryId: lockedBody.enquiryId,
      otp: differentOtp(lockedOtp),
    })
    assert.equal(attemptResponse.status, attempt === 4 ? 429 : 400)
  }
  assert.equal(savedEnquiries[3].emailVerificationAttemptCount, 5)

  failCustomerDelivery = true
  const unavailableEmailResponse = await post('/', {
    ...baseSubmission,
    projectDetails: 'This enquiry exercises customer email delivery failure.',
  })
  failCustomerDelivery = false
  assert.equal(unavailableEmailResponse.status, 503)
  const unavailableEmailBody = await unavailableEmailResponse.json()
  assert.match(unavailableEmailBody.enquiryId, /^[a-f\d]{24}$/i)
  assert.equal(unavailableEmailBody.retryAfterSeconds, 0)
  assert.equal('message' in unavailableEmailBody, false)

  const retryResponse = await post('/resend-otp', {
    enquiryId: unavailableEmailBody.enquiryId,
  })
  assert.equal(retryResponse.status, 202)
  const retryOtp = getOtp(sentMessages[6])
  const retryVerification = await post('/verify-email', {
    enquiryId: unavailableEmailBody.enquiryId,
    otp: retryOtp,
  })
  assert.equal(retryVerification.status, 200)
  assert.equal((await retryVerification.json()).notificationSent, true)
  assert.equal(savedEnquiries[4].emailVerified, true)

  for (let resend = 0; resend < 3; resend += 1) {
    savedEnquiries[3].emailVerificationResendAvailableAt = new Date(Date.now() - 1000)
    const resendResult = await post('/resend-otp', { enquiryId: lockedBody.enquiryId })
    assert.equal(resendResult.status, 202)
  }
  savedEnquiries[3].emailVerificationResendAvailableAt = new Date(Date.now() - 1000)
  const resendLimit = await post('/resend-otp', { enquiryId: lockedBody.enquiryId })
  assert.equal(resendLimit.status, 429)

  for (let request = 0; request < 3; request += 1) {
    const limitedResend = await post('/resend-otp', {
      enquiryId: 'bbbbbbbbbbbbbbbbbbbbbbbb',
    })
    if (request === 2) {
      assert.equal(limitedResend.status, 429)
      assert.equal((await limitedResend.json()).error, 'Too many code requests. Please try again later.')
    }
  }

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const rateLimitResponse = await post('/verify-email', {
      enquiryId: lockedBody.enquiryId,
      otp: differentOtp(lockedOtp),
    })
    if (attempt === 3) {
      assert.equal(rateLimitResponse.status, 429)
      assert.equal((await rateLimitResponse.json()).error, 'Too many verification attempts. Please try again later.')
    }
  }

  const submissionRateLimit = await post('/', {
    ...baseSubmission,
    projectDetails: 'A final request exceeds the submission rate limit.',
  })
  assert.equal(submissionRateLimit.status, 429)
})
