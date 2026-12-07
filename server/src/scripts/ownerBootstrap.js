import argon2 from 'argon2'
import Owner from '../models/Owner.js'
import User from '../models/User.js'

export class OwnerBootstrapError extends Error {}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase()
}

function validateCredentials(email, password) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new OwnerBootstrapError('Enter a valid owner email address.')
  }
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    throw new OwnerBootstrapError('Owner password must be between 12 and 128 characters.')
  }
}

function isDuplicateKeyError(error) {
  return error?.code === 11000
}

async function ensureSingleOwnerIndex(ownerModel) {
  try {
    await ownerModel.collection.createIndex(
      { role: 1 },
      {
        name: 'unique_owner_role',
        unique: true,
        partialFilterExpression: { role: 'owner' },
      },
    )
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new OwnerBootstrapError(
        'The database already contains multiple owners; resolve that conflict before continuing.',
      )
    }
    throw error
  }
}

export async function bootstrapOwnerAccount({
  email,
  name,
  password,
}, {
  ownerModel = Owner,
  userModel = User,
  hashPassword = (value) => argon2.hash(value, { type: argon2.argon2id }),
} = {}) {
  const normalizedEmail = normalizeEmail(email)
  const normalizedName = String(name || '').trim()
  validateCredentials(normalizedEmail, password)

  await ensureSingleOwnerIndex(ownerModel)
  if (await ownerModel.exists({ role: 'owner' })) {
    throw new OwnerBootstrapError(
      'An owner account already exists. Use the recovery mode to rotate its access.',
    )
  }

  const existingUser = await userModel.findOne({ email: normalizedEmail })
    .select('+sessionVersion')
  if (
    existingUser &&
    !['customer', 'admin'].includes(existingUser.role)
  ) {
    throw new OwnerBootstrapError('The selected account cannot be promoted to owner.')
  }
  if (!existingUser && (normalizedName.length < 2 || normalizedName.length > 100)) {
    throw new OwnerBootstrapError('A new owner name must be between 2 and 100 characters.')
  }
  if (existingUser && existingUser.accountStatus !== 'active') {
    throw new OwnerBootstrapError('The selected account is not active and cannot be promoted.')
  }

  const passwordHash = await hashPassword(password)
  try {
    if (existingUser) {
      const now = new Date()
      const result = await userModel.collection.updateOne(
        { _id: existingUser._id, role: existingUser.role },
        {
          $set: {
            role: 'owner',
            passwordHash,
            emailVerified: true,
            emailVerifiedAt: existingUser.emailVerifiedAt || now,
            sessionVersion: (existingUser.sessionVersion || 0) + 1,
            updatedAt: now,
          },
          $unset: {
            emailVerificationTokenHash: '',
            emailVerificationExpiresAt: '',
            passwordResetTokenHash: '',
            passwordResetExpiresAt: '',
          },
        },
      )
      if (result.matchedCount !== 1) {
        throw new OwnerBootstrapError('The account changed during promotion. Please retry.')
      }
      return { action: 'promoted' }
    }

    await ownerModel.create({
      name: normalizedName,
      email: normalizedEmail,
      passwordHash,
      role: 'owner',
      emailVerified: true,
      emailVerifiedAt: new Date(),
    })
    return { action: 'created' }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new OwnerBootstrapError(
        'An owner account already exists. No additional owner was created.',
      )
    }
    throw error
  }
}

export async function recoverOwnerAccount({
  currentEmail,
  newEmail = currentEmail,
  password,
}, {
  ownerModel = Owner,
  hashPassword = (value) => argon2.hash(value, { type: argon2.argon2id }),
} = {}) {
  const normalizedCurrentEmail = normalizeEmail(currentEmail)
  const normalizedNewEmail = normalizeEmail(newEmail)
  validateCredentials(normalizedNewEmail, password)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedCurrentEmail)) {
    throw new OwnerBootstrapError('Enter the current owner email address.')
  }

  await ensureSingleOwnerIndex(ownerModel)
  const owner = await ownerModel.findOne({ email: normalizedCurrentEmail })
    .select('+sessionVersion')
  if (!owner || owner.role !== 'owner' || owner.accountStatus !== 'active') {
    throw new OwnerBootstrapError('No active owner account matches that email address.')
  }

  const passwordHash = await hashPassword(password)
  try {
    const now = new Date()
    const result = await ownerModel.collection.updateOne(
      { _id: owner._id, role: 'owner', email: normalizedCurrentEmail },
      {
        $set: {
          email: normalizedNewEmail,
          passwordHash,
          emailVerified: true,
          emailVerifiedAt: owner.emailVerifiedAt || now,
          sessionVersion: (owner.sessionVersion || 0) + 1,
          updatedAt: now,
        },
      },
    )
    if (result.matchedCount !== 1) {
      throw new OwnerBootstrapError('Owner access changed during recovery. Please retry.')
    }
    return { action: 'recovered' }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new OwnerBootstrapError('The replacement email already belongs to an account.')
    }
    throw error
  }
}
