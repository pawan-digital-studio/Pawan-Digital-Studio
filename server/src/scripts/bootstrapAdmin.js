import argon2 from 'argon2'
import mongoose from 'mongoose'
import { env } from '../config/env.js'
import { connectDatabase } from '../database.js'
import User from '../models/User.js'

class BootstrapInputError extends Error {}

async function bootstrapAdmin() {
  const name = process.env.BOOTSTRAP_ADMIN_NAME?.trim()
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase()
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD

  if (!name || !email || !password) {
    throw new BootstrapInputError(
      'Set BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, and BOOTSTRAP_ADMIN_PASSWORD for this command.',
    )
  }
  if (name.length < 2 || name.length > 100 || password.length < 12 || password.length > 128) {
    throw new BootstrapInputError('Admin name or password does not meet the required length limits.')
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new BootstrapInputError('BOOTSTRAP_ADMIN_EMAIL must be a valid email address.')
  }
  if (!env.mongodbUri) {
    throw new BootstrapInputError('MONGODB_URI is required to bootstrap the admin account.')
  }

  await connectDatabase()
  if (await User.exists({ role: 'admin' })) {
    throw new BootstrapInputError('An admin account already exists; bootstrap is one-time only.')
  }

  await User.create({
    name,
    email,
    passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
    role: 'admin',
    emailVerified: true,
    emailVerifiedAt: new Date(),
  })
  console.info('Admin account bootstrapped successfully.')
}

bootstrapAdmin()
  .catch((error) => {
    console.error('Admin bootstrap failed.', {
      message: error instanceof BootstrapInputError
        ? error.message
        : 'Check MongoDB connectivity and backend diagnostics.',
      name: error.name,
      code: error.code,
    })
    process.exitCode = 1
  })
  .finally(() => mongoose.disconnect())
