import { createHmac, randomInt } from 'node:crypto'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { env } from '../config/env.js'
import { sendAdminEnquiryNotification, sendEnquiryVerificationEmail } from '../email/enquiryEmail.js'
import { mailTransport } from '../email/mailer.js'
import { getDatabaseStatus } from '../database.js'
import Enquiry from '../models/Enquiry.js'
import { isValidIndianMobile, normalizeIndianMobile } from '../../../shared/indianMobile.js'

const router = Router()
const duplicateWindowMs = 5 * 60 * 1000
const requestRateLimitWindowMs = 15 * 60 * 1000
const otpLifetimeMs = 5 * 60 * 1000
const resendCooldownMs = 60 * 1000
const maxVerificationAttempts = 5
const maxResends = 3
const projectTextWhitespaceCodes = new Set([9, 10, 13])
const duplicateEnquiryMessage =
  'Your enquiry has already been received. Our team will contact you soon.'

function hasControlCharacters(value, allowProjectWhitespace = false) {
  for (let index = 0; index < value.length; index += 1) {
    const characterCode = value.charCodeAt(index)
    if (
      characterCode === 127 ||
      (
        characterCode < 32 &&
        !(allowProjectWhitespace && projectTextWhitespaceCodes.has(characterCode))
      )
    ) {
      return true
    }
  }
  return false
}

const nameSchema = z.string()
  .trim()
  .min(2)
  .max(100)
  .refine((value) => !hasControlCharacters(value))
const projectTextSchema = z.string()
  .trim()
  .min(10)
  .max(3000)
  .refine((value) => !hasControlCharacters(value, true))
const enquirySchema = z.object({
  fullName: nameSchema,
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string()
    .transform(normalizeIndianMobile)
    .refine(isValidIndianMobile),
  businessName: z.string()
    .trim()
    .min(2)
    .max(120)
    .refine((value) => !hasControlCharacters(value)),
  websiteType: z.string()
    .trim()
    .min(2)
    .max(100)
    .refine((value) => !hasControlCharacters(value)),
  budget: z.string()
    .trim()
    .min(2)
    .max(120)
    .refine((value) => !hasControlCharacters(value)),
  projectDetails: projectTextSchema,
  website: z.string().trim().max(200).optional(),
}).strict()
const verificationSchema = z.object({
  enquiryId: z.string().regex(/^[a-f\d]{24}$/i),
  otp: z.string().regex(/^\d{6}$/),
}).strict()
const resendSchema = z.object({
  enquiryId: z.string().regex(/^[a-f\d]{24}$/i),
}).strict()

const submissionLimiter = rateLimit({
  windowMs: requestRateLimitWindowMs,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler(request, response) {
    return response.status(429).json({
      error: 'Too many enquiries. Please try again later.',
    })
  },
})

const verificationLimiter = rateLimit({
  windowMs: requestRateLimitWindowMs,
  limit: 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler(request, response) {
    return response.status(429).json({
      error: 'Too many verification attempts. Please try again later.',
    })
  },
})

const resendLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler(request, response) {
    return response.status(429).json({
      error: 'Too many code requests. Please try again later.',
    })
  },
})

function parseBody(schema, body, response) {
  const result = schema.safeParse(body)
  if (!result.success) {
    response.status(400).json({ error: 'Please check the request details and try again.' })
    return null
  }
  return result.data
}

function makeDeduplicationKey(input) {
  const normalizedSubmission = [
    input.fullName.toLowerCase(),
    input.email,
    input.phone,
    input.businessName.toLowerCase(),
    input.websiteType.toLowerCase(),
    input.budget,
    input.projectDetails,
  ]

  return createHmac('sha256', env.sessionSecret)
    .update(JSON.stringify(normalizedSubmission))
    .digest('hex')
}

function createOtp() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0')
}

function hashOtp(enquiryId, otp) {
  return createHmac('sha256', env.sessionSecret)
    .update(`${enquiryId.toString().toLowerCase()}:${otp}`)
    .digest('hex')
}

function hasEmailDeliveryConfiguration() {
  return Boolean(mailTransport && env.adminNotificationEmail)
}

function getResendDelaySeconds(enquiry) {
  const availableAt = enquiry.emailVerificationResendAvailableAt
  if (!availableAt) return 0
  return Math.max(0, Math.ceil((new Date(availableAt).getTime() - Date.now()) / 1000))
}

function findEnquiryById(enquiryId) {
  return Enquiry.findById(enquiryId).select(
    '+emailVerificationOtpHash +emailVerificationOtpExpiresAt ' +
    '+emailVerificationAttemptCount +emailVerificationResendCount ' +
    '+emailVerificationResendAvailableAt',
  )
}

function findEnquiryByDeduplicationKey(deduplicationKey) {
  return Enquiry.findOne({ deduplicationKey }).select(
    '+deduplicationKey +emailVerificationOtpHash +emailVerificationOtpExpiresAt ' +
    '+emailVerificationResendCount +emailVerificationResendAvailableAt',
  )
}

async function findRecentDuplicate(deduplicationKey, now) {
  const duplicateCutoff = new Date(now.getTime() - duplicateWindowMs)
  const existing = await findEnquiryByDeduplicationKey(deduplicationKey)
  if (!existing) return null
  if (!existing.createdAt || existing.createdAt > duplicateCutoff) return existing

  await Enquiry.updateOne(
    {
      _id: existing._id,
      deduplicationKey,
      createdAt: { $lte: duplicateCutoff },
    },
    { $unset: { deduplicationKey: 1 } },
  )

  const latest = await findEnquiryByDeduplicationKey(deduplicationKey)
  if (!latest) return null
  if (!latest.createdAt || latest.createdAt > duplicateCutoff) return latest

  throw new Error('Could not release an expired enquiry deduplication key.')
}

function sendDuplicateAcknowledgement(response) {
  return response.status(409).json({
    error: duplicateEnquiryMessage,
  })
}

async function deliverOtp(enquiry, otp, response, isResend = false) {
  try {
    await sendEnquiryVerificationEmail(enquiry, otp)
  } catch (error) {
    await Enquiry.updateOne(
      { _id: enquiry._id },
      { $set: { emailVerificationResendAvailableAt: new Date() } },
    )
    console.error('Enquiry verification email delivery failed.', {
      code: error?.code || 'UNKNOWN',
    })
    return response.status(503).json({
      error: 'We could not send a verification code. Please try again.',
      enquiryId: enquiry._id.toString(),
      retryAfterSeconds: 0,
    })
  }

  return response.status(202).json({
    enquiryId: enquiry._id.toString(),
    resendAfterSeconds: Math.ceil(resendCooldownMs / 1000),
    message: isResend
      ? 'If this enquiry is eligible, a new verification code has been sent.'
      : 'A verification code has been sent to your email.',
  })
}

router.post('/', submissionLimiter, async (request, response) => {
  if (!getDatabaseStatus().connected) {
    return response.status(503).json({ error: 'Enquiry service is temporarily unavailable.' })
  }

  const input = parseBody(enquirySchema, request.body, response)
  if (!input) return

  if (input.website) {
    return response.status(202).json({
      message: 'Thank you. If we can assist, we will be in touch.',
    })
  }

  const now = new Date()
  const deduplicationKey = makeDeduplicationKey(input)
  const existing = await findRecentDuplicate(deduplicationKey, now)
  if (existing) return sendDuplicateAcknowledgement(response)

  if (!hasEmailDeliveryConfiguration()) {
    return response.status(503).json({
      error: 'Email verification is temporarily unavailable.',
    })
  }

  const otp = createOtp()
  const enquiryId = new Enquiry()._id
  const otpHash = hashOtp(enquiryId, otp)
  let enquiry

  try {
    enquiry = await Enquiry.create({
      _id: enquiryId,
      customer: null,
      name: input.fullName,
      email: input.email,
      phone: input.phone,
      businessName: input.businessName,
      projectType: input.websiteType,
      budget: input.budget,
      projectDescription: input.projectDetails,
      status: 'pending_verification',
      emailVerified: false,
      emailVerificationOtpHash: otpHash,
      emailVerificationOtpExpiresAt: new Date(now.getTime() + otpLifetimeMs),
      emailVerificationAttemptCount: 0,
      emailVerificationResendCount: 0,
      emailVerificationResendAvailableAt: new Date(now.getTime() + resendCooldownMs),
      deduplicationKey,
    })
  } catch (error) {
    if (error?.code === 11000 && error?.keyPattern?.deduplicationKey) {
      const racedEnquiry = await findRecentDuplicate(deduplicationKey, now)
      if (racedEnquiry) return sendDuplicateAcknowledgement(response)
      return response.status(503).json({
        error: 'Enquiry service is temporarily unavailable.',
      })
    }
    throw error
  }

  return deliverOtp(enquiry, otp, response)
})

router.post('/resend-otp', resendLimiter, async (request, response) => {
  if (!getDatabaseStatus().connected) {
    return response.status(503).json({ error: 'Enquiry service is temporarily unavailable.' })
  }

  const input = parseBody(resendSchema, request.body, response)
  if (!input) return

  if (!hasEmailDeliveryConfiguration()) {
    return response.status(503).json({
      error: 'Email verification is temporarily unavailable.',
    })
  }

  const currentEnquiry = await findEnquiryById(input.enquiryId)
  if (!currentEnquiry || currentEnquiry.emailVerified) {
    return response.status(202).json({
      message: 'If this enquiry is eligible, a new verification code will be sent.',
    })
  }

  const now = new Date()
  const resendCount = currentEnquiry.emailVerificationResendCount || 0
  const resendDelaySeconds = getResendDelaySeconds(currentEnquiry)
  if (resendCount >= maxResends) {
    return response.status(429).json({
      error: 'The maximum number of verification code requests has been reached.',
    })
  }
  if (resendDelaySeconds > 0) {
    return response.status(429).json({
      error: 'Please wait before requesting another code.',
      retryAfterSeconds: resendDelaySeconds,
    })
  }

  const otp = createOtp()
  const otpHash = hashOtp(input.enquiryId, otp)
  const enquiry = await Enquiry.findOneAndUpdate({
    _id: input.enquiryId,
    emailVerified: { $ne: true },
    $and: [
      {
        $or: [
          { emailVerificationResendCount: { $lt: maxResends } },
          { emailVerificationResendCount: { $exists: false } },
        ],
      },
      {
        $or: [
          { emailVerificationResendAvailableAt: { $lte: now } },
          { emailVerificationResendAvailableAt: null },
          { emailVerificationResendAvailableAt: { $exists: false } },
        ],
      },
    ],
  }, {
    $set: {
      emailVerificationOtpHash: otpHash,
      emailVerificationOtpExpiresAt: new Date(now.getTime() + otpLifetimeMs),
      emailVerificationAttemptCount: 0,
      emailVerificationResendAvailableAt: new Date(now.getTime() + resendCooldownMs),
    },
    $inc: { emailVerificationResendCount: 1 },
  }, { returnDocument: 'after' })

  if (!enquiry) {
    const latestEnquiry = await findEnquiryById(input.enquiryId)
    if (!latestEnquiry || latestEnquiry.emailVerified) {
      return response.status(202).json({
        message: 'If this enquiry is eligible, a new verification code will be sent.',
      })
    }
    if ((latestEnquiry.emailVerificationResendCount || 0) >= maxResends) {
      return response.status(429).json({
        error: 'The maximum number of verification code requests has been reached.',
      })
    }
    return response.status(429).json({
      error: 'Please wait before requesting another code.',
      retryAfterSeconds: getResendDelaySeconds(latestEnquiry),
    })
  }

  return deliverOtp(enquiry, otp, response, true)
})

router.post('/verify-email', verificationLimiter, async (request, response) => {
  if (!getDatabaseStatus().connected) {
    return response.status(503).json({ error: 'Enquiry service is temporarily unavailable.' })
  }

  const input = parseBody(verificationSchema, request.body, response)
  if (!input) return

  const now = new Date()
  const enquiry = await Enquiry.findOneAndUpdate({
    _id: input.enquiryId,
    emailVerified: { $ne: true },
    emailVerificationOtpHash: hashOtp(input.enquiryId, input.otp),
    emailVerificationOtpExpiresAt: { $gt: now },
    $or: [
      { emailVerificationAttemptCount: { $lt: maxVerificationAttempts } },
      { emailVerificationAttemptCount: { $exists: false } },
    ],
  }, {
    $set: {
      emailVerified: true,
      emailVerifiedAt: now,
      status: 'new',
    },
    $unset: {
      emailVerificationOtpHash: 1,
      emailVerificationOtpExpiresAt: 1,
      emailVerificationAttemptCount: 1,
      emailVerificationResendCount: 1,
      emailVerificationResendAvailableAt: 1,
    },
  }, { returnDocument: 'after' })

  if (!enquiry) {
    const failedAttempt = await Enquiry.findOneAndUpdate({
      _id: input.enquiryId,
      emailVerified: { $ne: true },
      emailVerificationOtpExpiresAt: { $gt: now },
      emailVerificationOtpHash: { $exists: true },
      $or: [
        { emailVerificationAttemptCount: { $lt: maxVerificationAttempts } },
        { emailVerificationAttemptCount: { $exists: false } },
      ],
    }, {
      $inc: { emailVerificationAttemptCount: 1 },
    }, { returnDocument: 'after' }).select('+emailVerificationAttemptCount')

    if (failedAttempt && failedAttempt.emailVerificationAttemptCount >= maxVerificationAttempts) {
      return response.status(429).json({
        error: 'Too many incorrect codes. Request a new code to continue.',
      })
    }
    if (!failedAttempt) {
      const currentEnquiry = await findEnquiryById(input.enquiryId)
      if (
        currentEnquiry &&
        !currentEnquiry.emailVerified &&
        currentEnquiry.emailVerificationAttemptCount >= maxVerificationAttempts
      ) {
        return response.status(429).json({
          error: 'Too many incorrect codes. Request a new code to continue.',
        })
      }
    }

    return response.status(400).json({
      error: 'The verification code is invalid or expired.',
    })
  }

  let notificationSent = false
  try {
    await sendAdminEnquiryNotification(enquiry)
    await Enquiry.updateOne(
      { _id: enquiry._id, emailVerified: true },
      { $set: { adminNotificationSentAt: new Date() } },
    )
    notificationSent = true
  } catch (error) {
    console.error('Verified enquiry admin notification delivery failed.', {
      code: error?.code || 'UNKNOWN',
    })
  }

  return response.status(200).json({
    emailVerified: true,
    notificationSent,
    message: notificationSent
      ? 'Your email is verified. Thank you for your enquiry.'
      : 'Your email is verified, but we could not notify the studio. Please contact us directly.',
  })
})

export default router
