import mongoose from 'mongoose'

const { Schema } = mongoose

const attachmentSchema = new Schema({
  storageKey: {
    type: String,
    required: true,
    trim: true,
    maxlength: 1024,
  },
  fileName: {
    type: String,
    required: true,
    trim: true,
    maxlength: 255,
  },
  mimeType: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100,
  },
  size: {
    type: Number,
    required: true,
    min: 1,
  },
}, {
  _id: false,
})

const messageSchema = new Schema({
  conversation: {
    type: Schema.Types.ObjectId,
    ref: 'Conversation',
    required: true,
  },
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
    minlength: 1,
    maxlength: 10000,
  },
  attachment: {
    type: attachmentSchema,
    default: null,
  },
  isRead: {
    type: Boolean,
    default: false,
    required: true,
  },
  readAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
})

messageSchema.index({ conversation: 1, createdAt: -1, _id: -1 })

const Message = mongoose.models.Message || mongoose.model('Message', messageSchema)

export default Message
