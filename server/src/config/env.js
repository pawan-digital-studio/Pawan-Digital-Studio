import 'dotenv/config'
import { randomBytes } from 'node:crypto'

const allowedNodeEnvironments = new Set(['development', 'test', 'production'])
const nodeEnv = process.env.NODE_ENV?.trim() || 'development'

if (!allowedNodeEnvironments.has(nodeEnv)) {
  throw new Error('NODE_ENV must be development, test, or production.')
}

if (nodeEnv === 'production') {
  const missingVariables = [
    'PORT',
    'CLIENT_ORIGIN',
    'MONGODB_URI',
    'SESSION_SECRET',
    'TOTP_ENCRYPTION_KEY',
  ].filter(
    (name) => !process.env[name]?.trim(),
  )

  if (missingVariables.length) {
    throw new Error(
      `Missing required production environment variables: ${missingVariables.join(', ')}.`,
    )
  }
}

const port = Number(process.env.PORT || 4000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be an integer between 1 and 65535.')
}

const configuredOrigin = process.env.CLIENT_ORIGIN?.trim()
if (!configuredOrigin) {
  throw new Error('CLIENT_ORIGIN is required.')
}

let clientOrigin
try {
  const parsedOrigin = new URL(configuredOrigin)
  if (
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    parsedOrigin.pathname !== '/' ||
    parsedOrigin.search ||
    parsedOrigin.hash
  ) {
    throw new Error()
  }
  clientOrigin = parsedOrigin.origin
} catch {
  throw new Error('CLIENT_ORIGIN must be a valid origin URL without a path.')
}

if (nodeEnv === 'production' && !clientOrigin.startsWith('https://')) {
  throw new Error('CLIENT_ORIGIN must use HTTPS in production.')
}

const mongodbUri = process.env.MONGODB_URI?.trim() || null
if (mongodbUri && !/^mongodb(?:\+srv)?:\/\//i.test(mongodbUri)) {
  throw new Error('MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.')
}

const configuredSessionSecret = process.env.SESSION_SECRET?.trim()
if (
  configuredSessionSecret &&
  (configuredSessionSecret.length < 32 || /[<>]/.test(configuredSessionSecret))
) {
  throw new Error('SESSION_SECRET must be at least 32 characters and contain no placeholder markers.')
}
const sessionSecret = configuredSessionSecret || randomBytes(32).toString('base64url')

const configuredTotpEncryptionKey = process.env.TOTP_ENCRYPTION_KEY?.trim()
if (configuredTotpEncryptionKey && !/^[a-f0-9]{64}$/i.test(configuredTotpEncryptionKey)) {
  throw new Error('TOTP_ENCRYPTION_KEY must be a 64-character hexadecimal value.')
}
const totpEncryptionKey = configuredTotpEncryptionKey
  ? Buffer.from(configuredTotpEncryptionKey, 'hex')
  : null
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null

const sessionCookieSameSite =
  process.env.SESSION_COOKIE_SAME_SITE?.trim().toLowerCase() || 'lax'
if (!['strict', 'lax', 'none'].includes(sessionCookieSameSite)) {
  throw new Error('SESSION_COOKIE_SAME_SITE must be strict, lax, or none.')
}
if (sessionCookieSameSite === 'none' && nodeEnv !== 'production') {
  throw new Error('SESSION_COOKIE_SAME_SITE=none requires production HTTPS.')
}

const smtpKeys = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM']
const configuredSmtpKeys = smtpKeys.filter((name) => process.env[name]?.trim())
if (configuredSmtpKeys.length > 0 && configuredSmtpKeys.length !== smtpKeys.length) {
  const missingSmtpKeys = smtpKeys.filter((name) => !process.env[name]?.trim())
  throw new Error(`Incomplete SMTP configuration. Missing: ${missingSmtpKeys.join(', ')}.`)
}

let smtp = null
if (configuredSmtpKeys.length === smtpKeys.length) {
  const smtpPort = Number(process.env.SMTP_PORT)
  if (!Number.isInteger(smtpPort) || smtpPort < 1 || smtpPort > 65535) {
    throw new Error('SMTP_PORT must be an integer between 1 and 65535.')
  }

  const secureValue = process.env.SMTP_SECURE?.trim().toLowerCase()
  if (secureValue && !['true', 'false'].includes(secureValue)) {
    throw new Error('SMTP_SECURE must be true or false.')
  }

  smtp = Object.freeze({
    host: process.env.SMTP_HOST.trim(),
    port: smtpPort,
    secure: secureValue ? secureValue === 'true' : smtpPort === 465,
    user: process.env.SMTP_USER.trim(),
    password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM.trim(),
  })
}

const configuredAdminNotificationEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim().toLowerCase()
if (
  configuredAdminNotificationEmail &&
  (
    configuredAdminNotificationEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredAdminNotificationEmail)
  )
) {
  throw new Error('ADMIN_NOTIFICATION_EMAIL must be a valid email address.')
}

const turnUrls = (process.env.TURN_URLS || '')
  .split(',')
  .map((url) => url.trim())
  .filter(Boolean)
const turnSharedSecret = process.env.TURN_SHARED_SECRET?.trim() || null
if (Boolean(turnUrls.length) !== Boolean(turnSharedSecret)) {
  throw new Error('TURN_URLS and TURN_SHARED_SECRET must be configured together.')
}
if (turnSharedSecret && turnSharedSecret.length < 32) {
  throw new Error('TURN_SHARED_SECRET must be at least 32 characters.')
}
if (turnUrls.some((url) => !/^turns?:[^,\s]+$/i.test(url))) {
  throw new Error('TURN_URLS must contain comma-separated turn: or turns: URLs.')
}
const turn = turnUrls.length
  ? Object.freeze({
    urls: Object.freeze(turnUrls),
    sharedSecret: turnSharedSecret,
  })
  : null

export const env = Object.freeze({
  nodeEnv,
  port,
  clientOrigin,
  mongodbUri,
  sessionSecret,
  sessionCookieSameSite,
  totpEncryptionKey,
  googleClientId,
  adminNotificationEmail: configuredAdminNotificationEmail || null,
  smtp,
  turn,
})
