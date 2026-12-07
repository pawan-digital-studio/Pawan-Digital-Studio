import { randomBytes, createHash } from 'node:crypto'
import argon2 from 'argon2'
import bcrypt from 'bcryptjs'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { OAuth2Client } from 'google-auth-library'
import { env } from '../config/env.js'
import { mailTransport as transport } from '../email/mailer.js'
import { authenticate } from '../middleware/authenticate.js'
import { requireCsrf } from '../middleware/requireCsrf.js'
import Customer from '../models/Customer.js'
import User from '../models/User.js'
import {
  createRecoveryCodes,
  createTotpSetup,
  decryptTotpSecret,
  encryptTotpSecret,
  hashRecoveryCode,
  verifyTotp,
} from '../security/twoFactor.js'

const router = Router()
const googleOAuthClient = env.googleClientId ? new OAuth2Client(env.googleClientId) : null
const resetTokenLifetimeMs = 60 * 60 * 1000
const emailVerificationTokenLifetimeMs = 24 * 60 * 60 * 1000
const twoFactorSetupLifetimeMs = 10 * 60 * 1000
const twoFactorLoginLifetimeMs = 5 * 60 * 1000
const cookieOptions = { path: '/api' }
const dummyPasswordHash = await argon2.hash(randomBytes(32).toString('hex'), {
  type: argon2.argon2id,
})
const emailSchema = z.string().trim().email().max(254).transform((email) => email.toLowerCase())
const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: z.string().min(12).max(128),
  phone: z.string().trim().max(24).optional(),
}).strict()
const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
}).strict()
const googleLoginSchema = z.object({ credential: z.string().min(1).max(8192) }).strict()
const forgotPasswordSchema = z.object({ email: emailSchema }).strict()
const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i),
  password: z.string().min(12).max(128),
}).strict()
const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(24).nullable().optional(),
}).strict().refine((input) => Object.keys(input).length > 0)
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(12).max(128),
}).strict().refine((input) => input.currentPassword !== input.newPassword)
const themePreferenceSchema = z.object({
  themePreference: z.enum(['light', 'dark', 'system']),
}).strict()
const verifyEmailSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i),
}).strict()
const emptyBodySchema = z.object({}).strict()
const twoFactorCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
}).strict()
const twoFactorLoginSchema = z.object({
  code: z.string().regex(/^(?:\d{6}|(?:[a-f0-9]{4}-){4}[a-f0-9]{4})$/i),
}).strict()
const twoFactorSensitiveActionSchema = z.object({
  password: z.string().min(1).max(128),
  code: z.string().regex(/^\d{6}$/),
}).strict()

const registrationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Please try again later.' },
})
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again later.' },
})
const googleLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many Google sign-in attempts. Please try again later.' },
})
const passwordResetLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset attempts. Please try again later.' },
})
const emailVerificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many email verification attempts. Please try again later.' },
})
const resendVerificationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification email requests. Please try again later.' },
})
const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password change attempts. Please try again later.' },
})
const twoFactorSetupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many two-factor setup attempts. Please try again later.' },
})
const twoFactorEnableLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification attempts. Please try again later.' },
})
const twoFactorLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification attempts. Please try again later.' },
})
const twoFactorSensitiveActionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many security change attempts. Please try again later.' },
})

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone || null,
    role: user.role,
    emailVerified: user.emailVerified,
    themePreference: user.themePreference || 'system',
    createdAt: user.createdAt,
  }
}

function parseBody(schema, body, response) {
  const result = schema.safeParse(body)
  if (!result.success) {
    response.status(400).json({ error: 'Invalid request data.' })
    return null
  }
  return result.data
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function twoFactorSecretSelection(query) {
  return query.select(
    '+twoFactorSecretEncrypted ' +
    '+twoFactorSetupSecretEncrypted ' +
    '+twoFactorSetupExpiresAt ' +
    '+twoFactorRecoveryCodeHashes ' +
    '+twoFactorLastUsedTimeStep ' +
    '+sessionVersion ' +
    '+passwordHash',
  )
}

function twoFactorUnavailable(response) {
  if (env.totpEncryptionKey) return false
  response.status(503).json({
    error: 'Two-factor authentication is not configured on this server.',
  })
  return true
}

function timeStepNotPreviouslyUsed(timeStep) {
  return {
    $or: [
      { twoFactorLastUsedTimeStep: { $exists: false } },
      { twoFactorLastUsedTimeStep: { $lt: timeStep } },
    ],
  }
}

async function finishTwoFactorLogin(request, response, user) {
  await regenerateSession(request)
  request.session.userId = user.id
  request.session.sessionVersion = user.sessionVersion
  request.session.csrfToken = randomBytes(32).toString('hex')
  await saveSession(request)
  return response.json({
    user: publicUser(user),
    csrfToken: request.session.csrfToken,
  })
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

async function sendVerificationEmail(user, token) {
  if (!transport) return false

  const verificationUrl = new URL('/verify-email', env.clientOrigin)
  verificationUrl.searchParams.set('token', token)
  const safeName = escapeHtml(user.name)

  try {
    await transport.sendMail({
      from: env.smtp.from,
      to: user.email,
      subject: 'Verify your Pawan Digital Studio email',
      text: `Hello ${user.name},\n\nVerify your email address using this one-time link: ${verificationUrl.href}\n\nThis link expires in 24 hours. If you did not create an account, you can ignore this email.`,
      html: `<div style="font-family:Arial,sans-serif;color:#1f2937;line-height:1.6;max-width:560px;margin:0 auto;padding:32px"><h1 style="color:#111827;font-size:24px">Verify your email</h1><p>Hello ${safeName},</p><p>Thanks for creating a Pawan Digital Studio account. Confirm your email address by clicking the button below.</p><p style="margin:28px 0"><a href="${verificationUrl.href}" style="background:#2563eb;border-radius:6px;color:#ffffff;display:inline-block;padding:12px 20px;text-decoration:none">Verify email address</a></p><p>If the button does not work, copy and paste this link into your browser:<br><a href="${verificationUrl.href}">${verificationUrl.href}</a></p><p>This one-time link expires in 24 hours. If you did not create an account, you can ignore this email.</p></div>`,
    })
    return true
  } catch (error) {
    console.error('Email verification email delivery failed.', {
      name: error.name,
      code: error.code,
    })
    return false
  }
}

function regenerateSession(request) {
  return new Promise((resolve, reject) => {
    request.session.regenerate((error) => error ? reject(error) : resolve())
  })
}

function saveSession(request) {
  return new Promise((resolve, reject) => {
    request.session.save((error) => error ? reject(error) : resolve())
  })
}

function destroySession(request) {
  return new Promise((resolve, reject) => {
    request.session.destroy((error) => error ? reject(error) : resolve())
  })
}

async function verifyPassword(password, passwordHash) {
  try {
    if (passwordHash.startsWith('$argon2id$')) {
      return await argon2.verify(passwordHash, password)
    }
    if (/^\$2[aby]\$/.test(passwordHash)) {
      return await bcrypt.compare(password, passwordHash)
    }
  } catch (error) {
    console.error('Password hash verification failed.', {
      name: error.name,
      code: error.code,
    })
    return false
  }
  return false
}

router.get('/csrf', async (request, response) => {
  response.set('Cache-Control', 'no-store')
  if (!request.session.csrfToken) {
    request.session.csrfToken = randomBytes(32).toString('hex')
    await saveSession(request)
  }
  return response.json({ csrfToken: request.session.csrfToken })
})

async function verifyGoogleCredential(credential) {
  if (!googleOAuthClient) return null
  const ticket = await googleOAuthClient.verifyIdToken({
    idToken: credential,
    audience: env.googleClientId,
  })
  const claims = ticket.getPayload()
  if (!claims) return null
  const issuerValid = ['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)
  const audienceValid = claims.aud === env.googleClientId
  const expiryValid = Number.isFinite(Number(claims.exp)) && Number(claims.exp) * 1000 > Date.now()
  if (!issuerValid || !audienceValid || !expiryValid
    || !(claims.email_verified === true || claims.email_verified === 'true')
    || typeof claims.sub !== 'string' || !claims.sub
    || typeof claims.email !== 'string' || !emailSchema.safeParse(claims.email).success) return null
  return {
    email: claims.email.trim().toLowerCase(),
    name: (typeof claims.name === 'string' ? claims.name.trim() : '').slice(0, 100),
  }
}

router.post('/google', googleLoginLimiter, requireCsrf, async (request, response) => {
  if (!env.googleClientId) {
    return response.status(503).json({ error: 'Google sign-in is not configured.' })
  }
  const input = parseBody(googleLoginSchema, request.body, response)
  if (!input) return

  let identity
  try {
    identity = await verifyGoogleCredential(input.credential)
  } catch {
    return response.status(401).json({ error: 'Google could not verify this sign-in. Please try again.' })
  }
  if (!identity?.email) {
    return response.status(401).json({ error: 'Google could not verify this sign-in. Please try again.' })
  }

  let user = await Customer.findOne({ email: identity.email }).select('+sessionVersion')
  if (user && user.accountStatus !== 'active') {
    return response.status(401).json({ error: 'This account is unavailable.' })
  }
  if (!user) {
    const passwordHash = await argon2.hash(randomBytes(48).toString('base64url'), {
      type: argon2.argon2id,
    })
    const emailName = identity.email.split('@')[0].trim()
    const customerName = identity.name.length >= 2
      ? identity.name
      : emailName.length >= 2 ? emailName : 'Google Customer'
    try {
      user = await Customer.create({
        name: customerName,
        email: identity.email,
        passwordHash,
        role: 'customer',
        emailVerified: true,
        emailVerifiedAt: new Date(),
      })
    } catch (error) {
      if (error?.code !== 11000) throw error
      user = await Customer.findOne({ email: identity.email }).select('+sessionVersion')
    }
  } else if (!user.emailVerified) {
    user.emailVerified = true
    user.emailVerifiedAt = new Date()
    await user.save()
  }
  if (!user || user.accountStatus !== 'active') {
    return response.status(401).json({ error: 'This account is unavailable.' })
  }

  await regenerateSession(request)
  if (user.twoFactorEnabledAt) {
    request.session.twoFactorPendingUserId = user.id
    request.session.twoFactorPendingSessionVersion = user.sessionVersion
    request.session.twoFactorPendingExpiresAt = Date.now() + twoFactorLoginLifetimeMs
    request.session.csrfToken = randomBytes(32).toString('hex')
    await saveSession(request)
    return response.status(202).json({ requiresTwoFactor: true })
  }
  request.session.userId = user.id
  request.session.sessionVersion = user.sessionVersion || 0
  request.session.csrfToken = randomBytes(32).toString('hex')
  await saveSession(request)
  return response.json({ user: publicUser(user), csrfToken: request.session.csrfToken })
})

router.post('/register', registrationLimiter, requireCsrf, async (request, response) => {
  const input = parseBody(registerSchema, request.body, response)
  if (!input) return

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id })
  const verificationToken = randomBytes(32).toString('hex')
  try {
    const user = await Customer.create({
      name: input.name,
      email: input.email,
      passwordHash,
      emailVerificationTokenHash: hashToken(verificationToken),
      emailVerificationExpiresAt: new Date(Date.now() + emailVerificationTokenLifetimeMs),
      ...(input.phone ? { phone: input.phone } : {}),
      role: 'customer',
    })
    const verificationEmailSent = await sendVerificationEmail(user, verificationToken)
    return response.status(201).json({
      user: publicUser(user),
      verificationEmailSent,
    })
  } catch (error) {
    if (error?.code === 11000) {
      return response.status(409).json({ error: 'An account with this email already exists.' })
    }
    throw error
  }
})

router.post('/verify-email', emailVerificationLimiter, requireCsrf, async (request, response) => {
  const input = parseBody(verifyEmailSchema, request.body, response)
  if (!input) return

  const user = await User.findOneAndUpdate(
    {
      emailVerificationTokenHash: hashToken(input.token),
      emailVerificationExpiresAt: { $gt: new Date() },
      emailVerified: false,
      accountStatus: 'active',
    },
    {
      $set: { emailVerified: true, emailVerifiedAt: new Date() },
      $unset: { emailVerificationTokenHash: 1, emailVerificationExpiresAt: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  )

  if (!user) {
    return response.status(400).json({ error: 'Invalid or expired email verification token.' })
  }
  return response.json({ message: 'Email verified successfully.' })
})

router.post(
  '/resend-verification',
  resendVerificationLimiter,
  authenticate,
  requireCsrf,
  async (request, response) => {
    const input = parseBody(emptyBodySchema, request.body ?? {}, response)
    if (!input) return

    if (request.user.emailVerified) {
      return response.status(202).json({
        message: 'If your account needs verification, instructions will be sent.',
      })
    }

    if (!transport) {
      return response.status(503).json({
        error: 'Verification email could not be sent. Please try again later.',
      })
    }

    const token = randomBytes(32).toString('hex')
    request.user.emailVerificationTokenHash = hashToken(token)
    request.user.emailVerificationExpiresAt = new Date(
      Date.now() + emailVerificationTokenLifetimeMs,
    )
    await request.user.save()

    const emailSent = await sendVerificationEmail(request.user, token)
    if (!emailSent) {
      return response.status(503).json({
        error: 'Verification email could not be sent. Please try again later.',
      })
    }

    return response.status(202).json({
      message: 'If your account needs verification, instructions will be sent.',
    })
  },
)

router.post('/login', loginLimiter, requireCsrf, async (request, response) => {
  const input = parseBody(loginSchema, request.body, response)
  if (!input) return

  const user = await User.findOne({ email: input.email }).select('+passwordHash +sessionVersion')
  const validPassword = await verifyPassword(
    input.password,
    user?.passwordHash || dummyPasswordHash,
  )

  if (!user || !validPassword || user.accountStatus !== 'active') {
    return response.status(401).json({ error: 'Invalid email or password.' })
  }

  await regenerateSession(request)
  if (user.twoFactorEnabledAt) {
    request.session.twoFactorPendingUserId = user.id
    request.session.twoFactorPendingSessionVersion = user.sessionVersion
    request.session.twoFactorPendingExpiresAt = Date.now() + twoFactorLoginLifetimeMs
    request.session.csrfToken = randomBytes(32).toString('hex')
    await saveSession(request)
    return response.status(202).json({ requiresTwoFactor: true })
  }

  request.session.userId = user.id
  request.session.sessionVersion = user.sessionVersion
  request.session.csrfToken = randomBytes(32).toString('hex')
  await saveSession(request)
  return response.json({
    user: publicUser(user),
    csrfToken: request.session.csrfToken,
  })
})

router.get('/2fa/status', authenticate, (request, response) => {
  return response.json({
    enabled: Boolean(request.user.twoFactorEnabledAt),
    enabledAt: request.user.twoFactorEnabledAt,
  })
})

router.post(
  '/2fa/setup',
  twoFactorSetupLimiter,
  authenticate,
  requireCsrf,
  async (request, response) => {
    if (twoFactorUnavailable(response)) return

    const user = await twoFactorSecretSelection(User.findById(request.user._id))
    if (!user || user.accountStatus !== 'active') {
      return response.status(404).json({ error: 'Account not found.' })
    }
    if (user.twoFactorEnabledAt) {
      return response.status(409).json({ error: 'Two-factor authentication is already enabled.' })
    }

    const setup = await createTotpSetup(user.email)
    user.twoFactorSetupSecretEncrypted = encryptTotpSecret(
      setup.secret,
      env.totpEncryptionKey,
    )
    user.twoFactorSetupExpiresAt = new Date(Date.now() + twoFactorSetupLifetimeMs)
    await user.save()

    return response.json({
      qrCodeDataUrl: setup.qrCodeDataUrl,
      manualKey: setup.secret,
      expiresAt: user.twoFactorSetupExpiresAt,
    })
  },
)

router.post(
  '/2fa/enable',
  twoFactorEnableLimiter,
  authenticate,
  requireCsrf,
  async (request, response) => {
    const input = parseBody(twoFactorCodeSchema, request.body, response)
    if (!input) return
    if (twoFactorUnavailable(response)) return

    const user = await twoFactorSecretSelection(User.findById(request.user._id))
    if (!user || !user.twoFactorSetupSecretEncrypted || !user.twoFactorSetupExpiresAt) {
      return response.status(400).json({ error: 'Two-factor setup is not available.' })
    }

    const now = new Date()
    if (user.twoFactorSetupExpiresAt <= now) {
      await User.updateOne(
        { _id: user._id, twoFactorSetupSecretEncrypted: user.twoFactorSetupSecretEncrypted },
        { $unset: { twoFactorSetupSecretEncrypted: 1, twoFactorSetupExpiresAt: 1 } },
      )
      return response.status(400).json({
        error: 'Two-factor setup expired. Please start again.',
      })
    }

    const secret = decryptTotpSecret(user.twoFactorSetupSecretEncrypted, env.totpEncryptionKey)
    const timeStep = await verifyTotp(secret, input.code)
    if (timeStep === null) {
      return response.status(401).json({ error: 'Invalid verification code.' })
    }

    const { codes, hashes } = createRecoveryCodes()
    const enabledAt = new Date()
    const enabledUser = await User.findOneAndUpdate(
      {
        _id: user._id,
        accountStatus: 'active',
        twoFactorEnabledAt: null,
        twoFactorSetupSecretEncrypted: user.twoFactorSetupSecretEncrypted,
        twoFactorSetupExpiresAt: { $gt: now },
      },
      {
        $set: {
          twoFactorSecretEncrypted: user.twoFactorSetupSecretEncrypted,
          twoFactorEnabledAt: enabledAt,
          twoFactorRecoveryCodeHashes: hashes,
          twoFactorLastUsedTimeStep: timeStep,
        },
        $unset: {
          twoFactorSetupSecretEncrypted: 1,
          twoFactorSetupExpiresAt: 1,
        },
      },
      { returnDocument: 'after', runValidators: true },
    )
    if (!enabledUser) {
      return response.status(409).json({
        error: 'Two-factor setup changed. Please start again.',
      })
    }

    return response.json({
      enabled: true,
      recoveryCodes: codes,
    })
  },
)

router.post(
  '/2fa/verify-login',
  twoFactorLoginLimiter,
  requireCsrf,
  async (request, response) => {
    const input = parseBody(twoFactorLoginSchema, request.body, response)
    if (!input) return

    const pendingUserId = request.session.twoFactorPendingUserId
    const pendingExpiresAt = request.session.twoFactorPendingExpiresAt
    if (
      !pendingUserId ||
      typeof pendingExpiresAt !== 'number' ||
      pendingExpiresAt <= Date.now()
    ) {
      return response.status(401).json({ error: 'Two-factor login is no longer available.' })
    }

    if (twoFactorUnavailable(response)) return
    const user = await twoFactorSecretSelection(User.findById(pendingUserId))
    if (
      !user ||
      user.accountStatus !== 'active' ||
      !user.twoFactorEnabledAt ||
      !user.twoFactorSecretEncrypted ||
      user.sessionVersion !== request.session.twoFactorPendingSessionVersion
    ) {
      return response.status(401).json({ error: 'Invalid verification code.' })
    }

    let verifiedUser = null
    if (/^\d{6}$/.test(input.code)) {
      const secret = decryptTotpSecret(user.twoFactorSecretEncrypted, env.totpEncryptionKey)
      const timeStep = await verifyTotp(secret, input.code)
      if (timeStep !== null) {
        verifiedUser = await User.findOneAndUpdate(
          {
            _id: user._id,
            accountStatus: 'active',
            twoFactorEnabledAt: user.twoFactorEnabledAt,
            twoFactorSecretEncrypted: user.twoFactorSecretEncrypted,
            sessionVersion: user.sessionVersion,
            ...timeStepNotPreviouslyUsed(timeStep),
          },
          { $set: { twoFactorLastUsedTimeStep: timeStep } },
          { returnDocument: 'after', runValidators: true },
        )
      }
    } else {
      const recoveryCodeHash = hashRecoveryCode(input.code)
      verifiedUser = await User.findOneAndUpdate(
        {
          _id: user._id,
          accountStatus: 'active',
          twoFactorEnabledAt: user.twoFactorEnabledAt,
          twoFactorSecretEncrypted: user.twoFactorSecretEncrypted,
          sessionVersion: user.sessionVersion,
          twoFactorRecoveryCodeHashes: recoveryCodeHash,
        },
        { $pull: { twoFactorRecoveryCodeHashes: recoveryCodeHash } },
        { returnDocument: 'after', runValidators: true },
      )
    }

    if (!verifiedUser) {
      return response.status(401).json({ error: 'Invalid verification code.' })
    }

    return finishTwoFactorLogin(request, response, verifiedUser)
  },
)

router.post(
  '/2fa/disable',
  twoFactorSensitiveActionLimiter,
  authenticate,
  requireCsrf,
  async (request, response) => {
    const input = parseBody(twoFactorSensitiveActionSchema, request.body, response)
    if (!input) return
    if (twoFactorUnavailable(response)) return

    const user = await twoFactorSecretSelection(User.findById(request.user._id))
    if (
      !user ||
      !user.twoFactorEnabledAt ||
      !user.twoFactorSecretEncrypted ||
      !(await verifyPassword(input.password, user.passwordHash))
    ) {
      return response.status(401).json({ error: 'Password or verification code is incorrect.' })
    }

    const secret = decryptTotpSecret(user.twoFactorSecretEncrypted, env.totpEncryptionKey)
    const timeStep = await verifyTotp(secret, input.code)
    if (timeStep === null) {
      return response.status(401).json({ error: 'Password or verification code is incorrect.' })
    }

    const result = await User.updateOne(
      {
        _id: user._id,
        accountStatus: 'active',
        twoFactorEnabledAt: user.twoFactorEnabledAt,
        twoFactorSecretEncrypted: user.twoFactorSecretEncrypted,
        ...timeStepNotPreviouslyUsed(timeStep),
      },
      {
        $set: { twoFactorEnabledAt: null },
        $unset: {
          twoFactorSecretEncrypted: 1,
          twoFactorRecoveryCodeHashes: 1,
          twoFactorLastUsedTimeStep: 1,
          twoFactorSetupSecretEncrypted: 1,
          twoFactorSetupExpiresAt: 1,
        },
      },
      { runValidators: true },
    )
    if (result.modifiedCount !== 1) {
      return response.status(409).json({ error: 'Security settings changed. Please try again.' })
    }

    return response.json({ enabled: false })
  },
)

router.post(
  '/2fa/recovery-codes',
  twoFactorSensitiveActionLimiter,
  authenticate,
  requireCsrf,
  async (request, response) => {
    const input = parseBody(twoFactorSensitiveActionSchema, request.body, response)
    if (!input) return
    if (twoFactorUnavailable(response)) return

    const user = await twoFactorSecretSelection(User.findById(request.user._id))
    if (
      !user ||
      !user.twoFactorEnabledAt ||
      !user.twoFactorSecretEncrypted ||
      !(await verifyPassword(input.password, user.passwordHash))
    ) {
      return response.status(401).json({ error: 'Password or verification code is incorrect.' })
    }

    const secret = decryptTotpSecret(user.twoFactorSecretEncrypted, env.totpEncryptionKey)
    const timeStep = await verifyTotp(secret, input.code)
    if (timeStep === null) {
      return response.status(401).json({ error: 'Password or verification code is incorrect.' })
    }

    const { codes, hashes } = createRecoveryCodes()
    const result = await User.updateOne(
      {
        _id: user._id,
        accountStatus: 'active',
        twoFactorEnabledAt: user.twoFactorEnabledAt,
        twoFactorSecretEncrypted: user.twoFactorSecretEncrypted,
        ...timeStepNotPreviouslyUsed(timeStep),
      },
      {
        $set: {
          twoFactorRecoveryCodeHashes: hashes,
          twoFactorLastUsedTimeStep: timeStep,
        },
      },
      { runValidators: true },
    )
    if (result.modifiedCount !== 1) {
      return response.status(409).json({ error: 'Security settings changed. Please try again.' })
    }

    return response.json({ recoveryCodes: codes })
  },
)

router.post('/logout', requireCsrf, async (request, response) => {
  await destroySession(request)
  response.clearCookie('pds.sid', cookieOptions)
  return response.status(204).end()
})

router.get('/me', authenticate, (request, response) => {
  return response.json({ user: publicUser(request.user) })
})

router.patch('/me', authenticate, requireCsrf, async (request, response) => {
  const input = parseBody(profileUpdateSchema, request.body, response)
  if (!input) return

  const update = { $set: {} }
  if (input.name !== undefined) update.$set.name = input.name
  if (input.phone !== undefined) {
    if (input.phone) {
      update.$set.phone = input.phone
    } else {
      update.$unset = { phone: 1 }
    }
  }

  const user = await User.findOneAndUpdate(
    { _id: request.user._id, accountStatus: 'active' },
    update,
    { returnDocument: 'after', runValidators: true },
  )
  if (!user) {
    return response.status(404).json({ error: 'Account not found.' })
  }
  return response.json({ user: publicUser(user) })
})

router.post(
  '/change-password',
  changePasswordLimiter,
  authenticate,
  requireCsrf,
  async (request, response) => {
    const input = parseBody(changePasswordSchema, request.body, response)
    if (!input) return

    const user = await User.findById(request.user._id).select('+passwordHash +sessionVersion')
    if (!user || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
      return response.status(401).json({ error: 'Current password is incorrect.' })
    }

    const currentSessionVersion = user.sessionVersion
    const passwordHash = await argon2.hash(input.newPassword, { type: argon2.argon2id })
    const result = await User.updateOne(
      {
        _id: user._id,
        passwordHash: user.passwordHash,
        sessionVersion: user.sessionVersion,
      },
      {
        $set: { passwordHash },
        $inc: { sessionVersion: 1 },
      },
      { runValidators: true },
    )
    if (result.modifiedCount !== 1) {
      return response.status(409).json({
        error: 'Account credentials changed. Please sign in again and retry.',
      })
    }

    request.session.sessionVersion = currentSessionVersion + 1
    await saveSession(request)
    return response.json({ message: 'Password changed successfully.' })
  },
)

router.post('/sessions/revoke-others', authenticate, requireCsrf, async (request, response) => {
  const currentSessionVersion = request.user.sessionVersion
  const result = await User.updateOne(
    {
      _id: request.user._id,
      accountStatus: 'active',
      sessionVersion: currentSessionVersion,
    },
    { $inc: { sessionVersion: 1 } },
    { runValidators: true },
  )

  if (result.modifiedCount !== 1) {
    return response.status(409).json({
      error: 'Session security changed. Please sign in again and retry.',
    })
  }

  request.session.sessionVersion = currentSessionVersion + 1
  await saveSession(request)
  return response.json({ message: 'Other sessions have been signed out.' })
})

router.get('/theme', authenticate, (request, response) => {
  return response.json({
    themePreference: request.user.themePreference || 'system',
  })
})

router.patch('/theme', authenticate, requireCsrf, async (request, response) => {
  const input = parseBody(themePreferenceSchema, request.body, response)
  if (!input) return

  const user = await User.findOneAndUpdate(
    { _id: request.user._id, accountStatus: 'active' },
    { $set: { themePreference: input.themePreference } },
    { returnDocument: 'after', runValidators: true },
  )
  if (!user) {
    return response.status(404).json({ error: 'Account not found.' })
  }
  return response.json({
    themePreference: user.themePreference,
  })
})

router.post('/forgot-password', passwordResetLimiter, requireCsrf, async (request, response) => {
  const input = parseBody(forgotPasswordSchema, request.body, response)
  if (!input) return

  if (!transport) {
    return response.status(503).json({
      error: 'Password reset email integration is pending SMTP configuration.',
    })
  }

  const user = await User.findOne({ email: input.email, accountStatus: 'active' })
  if (user) {
    const token = randomBytes(32).toString('hex')
    user.passwordResetTokenHash = hashToken(token)
    user.passwordResetExpiresAt = new Date(Date.now() + resetTokenLifetimeMs)
    await user.save()

    const resetUrl = new URL('/reset-password', env.clientOrigin)
    resetUrl.searchParams.set('token', token)
    try {
      await transport.sendMail({
        from: env.smtp.from,
        to: user.email,
        subject: 'Reset your Pawan Digital Studio password',
        text: `Use this one-time link to reset your password: ${resetUrl.href}\n\nThe link expires in one hour.`,
      })
    } catch (error) {
      console.error('Password reset email delivery failed.', {
        name: error.name,
        code: error.code,
      })
    }
  }

  return response.status(202).json({
    message: 'If an eligible account exists, password reset instructions will be sent.',
  })
})

router.post('/reset-password', passwordResetLimiter, requireCsrf, async (request, response) => {
  const input = parseBody(resetPasswordSchema, request.body, response)
  if (!input) return

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id })
  const user = await User.findOneAndUpdate(
    {
      passwordResetTokenHash: hashToken(input.token),
      passwordResetExpiresAt: { $gt: new Date() },
      accountStatus: 'active',
    },
    {
      $set: { passwordHash },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 },
      $inc: { sessionVersion: 1 },
    },
    { returnDocument: 'after', runValidators: true },
  )

  if (!user) {
    return response.status(400).json({ error: 'Invalid or expired password reset token.' })
  }
  return response.json({ message: 'Password has been reset. Please log in again.' })
})

export default router
