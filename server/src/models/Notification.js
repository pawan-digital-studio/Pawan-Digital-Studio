import mongoose from 'mongoose'

const { Schema } = mongoose

const relatedResourceSchema = new Schema({
  model: {
    type: String,
    enum: ['Enquiry', 'Conversation', 'Message'],
    required: true,
  },
  id: {
    type: Schema.Types.ObjectId,
    refPath: 'relatedResource.model',
    required: true,
  },
}, {
  _id: false,
})

const notificationSchema = new Schema({
  recipient: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160,
  },
  message: {
    type: String,
    required: true,
    trim: true,
    maxlength: 2000,
  },
  type: {
    type: String,
    enum: ['enquiry', 'message', 'account', 'system'],
    default: 'system',
    required: true,
  },
  relatedResource: {
    type: relatedResourceSchema,
    default: null,
  },
  isRead: {
    type: Boolean,
    default: false,
    required: true,
  },
}, {
  timestamps: true,
})

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 })
notificationSchema.index({ recipient: 1, createdAt: -1, _id: -1 })

const Notification = mongoose.models.Notification
  || mongoose.model('Notification', notificationSchema)

export default Notification
