import mongoose from 'mongoose'

const { Schema } = mongoose

const aiMessageSchema = new Schema({
  role: {
    type: String,
    enum: ['user', 'assistant'],
    required: true,
  },
  content: {
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength: 10000,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    required: true,
  },
}, {
  _id: false,
})

const aiConversationSchema = new Schema({
  customer: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  sessionId: {
    type: String,
    required: true,
    trim: true,
    minlength: 16,
    maxlength: 128,
  },
  messages: {
    type: [aiMessageSchema],
    default: [],
  },
  consentStatus: {
    type: String,
    enum: ['pending', 'granted', 'withdrawn'],
    default: 'pending',
    required: true,
  },
  consentAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
})

aiConversationSchema.index({ sessionId: 1 }, { unique: true })
aiConversationSchema.index({ customer: 1, updatedAt: -1 })

const AIConversation = mongoose.models.AIConversation
  || mongoose.model('AIConversation', aiConversationSchema)

export default AIConversation
