import mongoose from 'mongoose'

const { Schema } = mongoose

const enquirySchema = new Schema({
  customer: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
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
    match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  },
  phone: {
    type: String,
    trim: true,
    maxlength: 24,
  },
  businessName: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 120,
  },
  projectType: {
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 100,
  },
  projectDescription: {
    type: String,
    required: true,
    trim: true,
    minlength: 10,
    maxlength: 5000,
  },
  budget: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  status: {
    type: String,
    enum: [
      'pending_verification',
      'new',
      'contacted',
      'in_progress',
      'completed',
      'rejected',
      'cancelled',
    ],
    default: 'new',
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
  emailVerificationOtpHash: {
    type: String,
    select: false,
  },
  emailVerificationOtpExpiresAt: {
    type: Date,
    select: false,
  },
  emailVerificationAttemptCount: {
    type: Number,
    default: 0,
    min: 0,
    select: false,
  },
  emailVerificationResendCount: {
    type: Number,
    default: 0,
    min: 0,
    select: false,
  },
  emailVerificationResendAvailableAt: {
    type: Date,
    default: null,
    select: false,
  },
  adminNotificationSentAt: {
    type: Date,
    default: null,
    select: false,
  },
  deduplicationKey: {
    type: String,
    select: false,
  },
}, {
  timestamps: true,
})

enquirySchema.index({ customer: 1, createdAt: -1 })
enquirySchema.index({ status: 1, createdAt: -1 })
enquirySchema.index({ deduplicationKey: 1 }, { unique: true, sparse: true })

const Enquiry = mongoose.models.Enquiry || mongoose.model('Enquiry', enquirySchema)

export default Enquiry
