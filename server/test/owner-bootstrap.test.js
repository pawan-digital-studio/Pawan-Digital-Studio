import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  bootstrapOwnerAccount,
  OwnerBootstrapError,
  recoverOwnerAccount,
} from '../src/scripts/ownerBootstrap.js'
import { requireAdmin, requireOwner } from '../src/middleware/authorizeRole.js'
import User from '../src/models/User.js'

function fakeQuery(value) {
  return {
    select() {
      return Promise.resolve(value)
    },
  }
}

function fakeOwnerModel({ ownerExists = false, owner = null } = {}) {
  return {
    collection: {
      createIndex: async () => 'unique_owner_role',
      updateOne: async () => ({ matchedCount: 1 }),
    },
    exists: async () => ownerExists,
    findOne: () => fakeQuery(owner),
    create: async () => ({}),
  }
}

function invokeMiddleware(middleware, role) {
  let statusCode = null
  let authorized = false
  middleware(
    { user: { role } },
    {
      status(code) {
        statusCode = code
        return this
      },
      json() {
        return this
      },
    },
    () => { authorized = true },
  )
  return { statusCode, authorized }
}

test('Owner bootstrap creates an account using the existing user collection and hash system', async () => {
  let createdUser
  const ownerModel = fakeOwnerModel()
  ownerModel.create = async (data) => { createdUser = data }

  const result = await bootstrapOwnerAccount({
    email: ' OWNER@example.com ',
    name: 'Studio Owner',
    password: 'a secure owner password',
  }, {
    ownerModel,
    userModel: {
      findOne: () => fakeQuery(null),
    },
    hashPassword: async () => '$argon2id$hashed-owner-password',
  })

  assert.equal(result.action, 'created')
  assert.equal(createdUser.role, 'owner')
  assert.equal(createdUser.email, 'owner@example.com')
  assert.equal(createdUser.emailVerified, true)
  assert.equal(createdUser.passwordHash, '$argon2id$hashed-owner-password')
})

test('Owner bootstrap safely promotes an active customer and revokes existing sessions', async () => {
  const existingUser = {
    _id: 'customer-id',
    role: 'customer',
    accountStatus: 'active',
    sessionVersion: 4,
    emailVerified: false,
  }
  let update
  const ownerModel = fakeOwnerModel()
  const userModel = {
    findOne: () => fakeQuery(existingUser),
    collection: {
      updateOne: async (filter, change) => {
        update = { filter, change }
        return { matchedCount: 1 }
      },
    },
  }

  const result = await bootstrapOwnerAccount({
    email: 'customer@example.com',
    password: 'a secure owner password',
  }, {
    ownerModel,
    userModel,
    hashPassword: async () => '$argon2id$replacement-hash',
  })

  assert.equal(result.action, 'promoted')
  assert.equal(update.filter.role, 'customer')
  assert.equal(update.change.$set.role, 'owner')
  assert.equal(update.change.$set.sessionVersion, 5)
  assert.equal(update.change.$set.passwordHash, '$argon2id$replacement-hash')
  assert.equal(update.change.$unset.passwordResetTokenHash, '')
})

test('Owner bootstrap refuses a second owner and inactive-account promotion', async () => {
  await assert.rejects(
    bootstrapOwnerAccount({
      email: 'owner@example.com',
      name: 'Another Owner',
      password: 'a secure owner password',
    }, {
      ownerModel: fakeOwnerModel({ ownerExists: true }),
      userModel: { findOne: () => fakeQuery(null) },
    }),
    (error) => error instanceof OwnerBootstrapError && /already exists/.test(error.message),
  )

  await assert.rejects(
    bootstrapOwnerAccount({
      email: 'disabled@example.com',
      password: 'a secure owner password',
    }, {
      ownerModel: fakeOwnerModel(),
      userModel: {
        findOne: () => fakeQuery({
          _id: 'disabled-id',
          role: 'customer',
          accountStatus: 'disabled',
        }),
      },
    }),
    /not active/,
  )
})

test('Owner recovery only rotates the existing owner credentials and session version', async () => {
  const owner = {
    _id: 'owner-id',
    role: 'owner',
    accountStatus: 'active',
    sessionVersion: 8,
  }
  let update
  const ownerModel = fakeOwnerModel({ owner })
  ownerModel.collection.updateOne = async (filter, change) => {
    update = { filter, change }
    return { matchedCount: 1 }
  }

  const result = await recoverOwnerAccount({
    currentEmail: 'owner@example.com',
    newEmail: 'new-owner@example.com',
    password: 'a new secure owner password',
  }, {
    ownerModel,
    hashPassword: async () => '$argon2id$new-owner-password',
  })

  assert.equal(result.action, 'recovered')
  assert.equal(update.filter.role, 'owner')
  assert.equal(update.change.$set.email, 'new-owner@example.com')
  assert.equal(update.change.$set.sessionVersion, 9)
  assert.equal(update.change.$set.passwordHash, '$argon2id$new-owner-password')
})

test('Owner role receives admin access while admin-only access is denied to customer', () => {
  assert.equal(invokeMiddleware(requireAdmin, 'owner').authorized, true)
  assert.equal(invokeMiddleware(requireAdmin, 'customer').statusCode, 403)
  assert.equal(invokeMiddleware(requireOwner, 'admin').statusCode, 403)
  assert.equal(invokeMiddleware(requireOwner, 'owner').authorized, true)
})

test('Owner schema enforces a single role without creating a separate identity collection', () => {
  const index = User.schema.indexes().find(([keys, options]) => (
    keys.role === 1 && options.name === 'unique_owner_role'
  ))
  assert.ok(index)
  assert.equal(index[1].unique, true)
  assert.deepEqual(index[1].partialFilterExpression, { role: 'owner' })
  assert.equal(User.schema.path('role').enumValues.includes('owner'), true)
})
