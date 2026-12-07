import mongoose from 'mongoose'
import { env } from './config/env.js'

const databaseStates = new Map([
  [0, 'disconnected'],
  [1, 'connected'],
  [2, 'connecting'],
  [3, 'disconnecting'],
])

const diagnosticFields = [
  'name',
  'message',
  'code',
  'syscall',
  'hostname',
  'address',
  'port',
  'errno',
  'type',
]

function getConnectionSecrets(uri) {
  const secrets = new Set([uri])

  try {
    const parsedUri = new URL(uri)
    for (const value of [parsedUri.username, parsedUri.password]) {
      if (value) {
        secrets.add(value)
        try {
          secrets.add(decodeURIComponent(value))
        } catch {
          // Keep the encoded credential redaction if decoding is invalid.
        }
      }
    }
  } catch {
    // The full URI is still redacted even if it cannot be parsed.
  }

  return [...secrets].filter(Boolean).sort((left, right) => right.length - left.length)
}

function sanitizeDiagnostic(value, secrets) {
  let sanitized = String(value)
  for (const secret of secrets) {
    sanitized = sanitized.split(secret).join('[REDACTED]')
  }

  return sanitized
    .replace(/mongodb(?:\+srv)?:\/\/[^\s"'<>]+/gi, '[REDACTED_MONGODB_URI]')
    .replace(
      /((?:user(?:name)?|password|passwd|pwd)\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s,;}\]]+)/gi,
      '$1[REDACTED]',
    )
}

function summarizeDiagnostic(value, secrets, depth = 0, visited = new WeakSet()) {
  if (value === null || value === undefined) {
    return value ?? null
  }
  if (typeof value === 'string') {
    return sanitizeDiagnostic(value, secrets)
  }
  if (typeof value !== 'object') {
    return value
  }
  if (depth >= 5 || visited.has(value)) {
    return '[Nested diagnostic omitted]'
  }
  visited.add(value)

  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) =>
      summarizeDiagnostic(item, secrets, depth + 1, visited),
    )
  }

  if (value instanceof Map) {
    return [...value.entries()].slice(0, 10).map(([key, item]) => {
      const details = summarizeDiagnostic(item, secrets, depth + 1, visited)
      return {
        address: sanitizeDiagnostic(key, secrets),
        ...(details && typeof details === 'object' ? details : { message: details }),
      }
    })
  }

  const summary = {}
  for (const field of diagnosticFields) {
    const fieldValue = value[field]
    if (typeof fieldValue === 'string' || typeof fieldValue === 'number') {
      summary[field] = typeof fieldValue === 'string'
        ? sanitizeDiagnostic(fieldValue, secrets)
        : fieldValue
    }
  }

  for (const field of ['cause', 'reason', 'error']) {
    if (value[field] !== undefined) {
      summary[field] = summarizeDiagnostic(
        value[field],
        secrets,
        depth + 1,
      )
    }
  }

  if (value.servers instanceof Map) {
    summary.servers = summarizeDiagnostic(value.servers, secrets, depth + 1, visited)
  }
  if (Array.isArray(value.errors)) {
    summary.errors = summarizeDiagnostic(value.errors, secrets, depth + 1, visited)
  }

  return summary
}

export function summarizeDatabaseError(error, uri = env.mongodbUri) {
  const secrets = getConnectionSecrets(uri)
  const details = summarizeDiagnostic(error, secrets)
  return {
    ...details,
    name: details.name ?? error?.name ?? null,
    message: details.message ?? sanitizeDiagnostic(error?.message ?? String(error), secrets),
    code: details.code ?? null,
    cause: details.cause ?? null,
    reason: details.reason ?? null,
  }
}

export async function connectDatabase(uri = env.mongodbUri) {
  if (!uri) {
    throw new Error('MONGODB_URI is not configured.')
  }

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
    console.info('MongoDB connection established.')
    return mongoose.connection
  } catch (error) {
    console.error(
      'MongoDB connection failed.',
      summarizeDatabaseError(error, uri),
    )
    throw error
  }
}

export function getDatabaseStatus() {
  const state = mongoose.connection.readyState
  return {
    connected: state === 1,
    state: databaseStates.get(state) || 'unknown',
  }
}
