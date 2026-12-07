import mongoose from 'mongoose'

const { Schema } = mongoose

const lastMessageSchema = new Schema({
  sender: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  senderRole: {
    type: String,
    enum: ['customer', 'admin', 'owner'],
    required: true,
  },
  text: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  },
  createdAt: {
    type: Date,
    required: true,
  },
}, {
  _id: false,
})

const conversationSchema = new Schema({
  customer: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  type: {
    type: String,
    enum: ['human', 'ai'],
    default: 'human',
    required: true,
  },
  assignedAdmin: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    default: null,
  },
  enquiry: {
    type: Schema.Types.ObjectId,
    ref: 'Enquiry',
    default: null,
  },
  status: {
    type: String,
    enum: ['open', 'closed'],
    default: 'open',
    required: true,
  },
  lastMessageAt: {
    type: Date,
    default: null,
  },
  lastMessage: {
    type: lastMessageSchema,
    default: null,
  },
  unreadCustomerCount: {
    type: Number,
    default: 0,
    min: 0,
    required: true,
  },
  unreadAdminCount: {
    type: Number,
    default: 0,
    min: 0,
    required: true,
  },
}, {
  timestamps: true,
})

conversationSchema.index({ customer: 1, updatedAt: -1 })
conversationSchema.index({ type: 1, status: 1, lastMessageAt: -1 })

const Conversation = mongoose.models.Conversation
  || mongoose.model('Conversation', conversationSchema)

export default Conversation
