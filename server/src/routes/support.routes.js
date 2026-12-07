import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { z } from 'zod'
import { authenticate } from '../middleware/authenticate.js'
import { authorizeRole, requireCustomer } from '../middleware/authorizeRole.js'
import { requireCsrf } from '../middleware/requireCsrf.js'
import { isStaffRole } from '../utils/roles.js'
import Conversation from '../models/Conversation.js'
import Enquiry from '../models/Enquiry.js'
import {
  findSupportMessageHistory,
  supportConversationIdSchema as conversationIdSchema,
  supportMessagePageQuerySchema as pageQuerySchema,
} from '../utils/supportMessageHistory.js'

const router = Router()
const createConversationSchema = z.object({}).strict()

const conversationCreationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many support conversation requests. Please try again later.' },
})

function publicConversation(conversation, unreadCount) {
  return {
    id: String(conversation._id),
    status: conversation.status,
    enquiry: conversation.enquiry || null,
    lastMessage: conversation.lastMessage || null,
    unreadCount,
    updatedAt: conversation.updatedAt,
  }
}

function isConversationParticipant(user, conversation) {
  if (!conversation || conversation.type !== 'human') return false
  if (isStaffRole(user.role)) return true
  return user.role === 'customer' &&
    String(conversation.customer) === String(user._id)
}

async function findLinkableEnquiry(user) {
  if (!user.emailVerified) return null

  const alreadyLinked = await Enquiry.findOne({
    customer: user._id,
    emailVerified: true,
  }).sort({ createdAt: -1 }).select('_id').lean()
  if (alreadyLinked) return alreadyLinked._id

  const unclaimed = await Enquiry.findOneAndUpdate(
    {
      customer: null,
      email: user.email,
      emailVerified: true,
    },
    { $set: { customer: user._id } },
    { returnDocument: 'after', sort: { createdAt: -1 } },
  ).select('_id').lean()

  return unclaimed?._id || null
}

router.get(
  '/conversations/current',
  authenticate,
  requireCustomer,
  async (request, response) => {
    const conversation = await Conversation.findOne({
      customer: request.user._id,
      type: 'human',
      status: 'open',
    }).sort({ updatedAt: -1 }).lean()

    if (!conversation) {
      return response.json({ conversation: null })
    }

    return response.json({
      conversation: publicConversation(
        conversation,
        conversation.unreadCustomerCount || 0,
      ),
    })
  },
)

router.post(
  '/conversations',
  authenticate,
  requireCustomer,
  conversationCreationLimiter,
  requireCsrf,
  async (request, response) => {
    const parsedBody = createConversationSchema.safeParse(request.body)
    if (!parsedBody.success) {
      return response.status(400).json({ error: 'Invalid conversation request.' })
    }

    let conversation = await Conversation.findOne({
      customer: request.user._id,
      type: 'human',
      status: 'open',
    }).sort({ updatedAt: -1 })
    let status = 200

    if (!conversation) {
      const enquiry = await findLinkableEnquiry(request.user)
      conversation = await Conversation.create({
        customer: request.user._id,
        enquiry,
        type: 'human',
        status: 'open',
      })
      status = 201
    }

    const result = await Conversation.findById(conversation._id).lean()
    if (!result) {
      throw new Error('Support conversation could not be confirmed after saving.')
    }

    request.app.locals.supportIo
      ?.to('admin-inbox')
      .emit('support:conversation-created', { conversationId: String(result._id) })

    return response.status(status).json({
      conversation: publicConversation(result, result.unreadCustomerCount || 0),
    })
  },
)

router.get(
  '/conversations/:conversationId/messages',
  authenticate,
  authorizeRole('customer', 'admin', 'owner'),
  async (request, response) => {
    const idResult = conversationIdSchema.safeParse(request.params.conversationId)
    const queryResult = pageQuerySchema.safeParse(request.query)
    if (!idResult.success || !queryResult.success) {
      return response.status(400).json({ error: 'Invalid conversation history request.' })
    }

    const result = await findSupportMessageHistory(
      idResult.data,
      queryResult.data,
      (conversation) => isConversationParticipant(request.user, conversation),
    )
    if (!result) {
      return response.status(404).json({ error: 'Conversation not found.' })
    }
    if (result.invalidCursor) {
      return response.status(400).json({ error: 'Invalid message history cursor.' })
    }

    return response.json(result.history)
  },
)

export default router
