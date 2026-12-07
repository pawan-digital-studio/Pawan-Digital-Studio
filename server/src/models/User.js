import mongoose from 'mongoose'

const { Schema } = mongoose
const passwordHashPattern = /^\$(?:argon2(?:id|i|d)\$|2[aby]\$\d{2}\$)/

const userSchema = new Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: 254,
  },
  passwordHash: {
    type: String,
    required: true,
    select: false,
    validate: {
      validator: (value) => passwordHashPattern.test(value),
      message: 'passwordHash must contain an Argon2 or bcrypt encoded hash.',
    },
  },
  phone: {
    type: String,
    trim: true,
    maxlength: 24,
  },
  role: {
    type: String,
    enum: ['customer', 'admin', 'owner'],
    default: 'customer',
    required: true,
  },
  accountStatus: {
    type: String,
    enum: ['active', 'suspended', 'disabled'],
    default: 'active',
    required: true,
  },
  emailVerified: {
    type: Boolean,
    default: false,
    required: true,
  },
  emailVerifiedAt: {
    type: Date,
    default: null,
  },
  themePreference: {
    type: String,
    enum: ['light', 'dark', 'system'],
    default: 'system',
    required: true,
  },
  twoFactorSecretEncrypted: {
    type: String,
    select: false,
  },
  twoFactorSetupSecretEncrypted: {
    type: String,
    select: false,
  },
  twoFactorSetupExpiresAt: {
    type: Date,
    select: false,
  },
  twoFactorEnabledAt: {
    type: Date,
    default: null,
  },
  twoFactorRecoveryCodeHashes: {
    type: [String],
    default: undefined,
    select: false,
  },
  twoFactorLastUsedTimeStep: {
    type: Number,
    min: 0,
    select: false,
  },
  emailVerificationTokenHash: {
    type: String,
    select: false,
  },
  emailVerificationExpiresAt: {
    type: Date,
    select: false,
  },
  sessionVersion: {
    type: Number,
    default: 0,
    min: 0,
    select: false,
  },
  passwordResetTokenHash: {
    type: String,
    select: false,
  },
  passwordResetExpiresAt: {
    type: Date,
    select: false,
  },
}, {
  timestamps: true,
  discriminatorKey: 'role',
})

userSchema.index({ email: 1 }, { unique: true })
userSchema.index(
  { role: 1 },
  {
    name: 'unique_owner_role',
    unique: true,
    partialFilterExpression: { role: 'owner' },
  },
)
userSchema.index({ passwordResetTokenHash: 1, passwordResetExpiresAt: 1 })
userSchema.index({ emailVerificationTokenHash: 1, emailVerificationExpiresAt: 1 })

const User = mongoose.models.User || mongoose.model('User', userSchema)

export default User
