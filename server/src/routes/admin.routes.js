import { Router } from 'express'
import { z } from 'zod'
import { authenticate } from '../middleware/authenticate.js'
import { requireAdmin } from '../middleware/authorizeRole.js'
import { requireCsrf } from '../middleware/requireCsrf.js'
import Conversation from '../models/Conversation.js'
import Enquiry from '../models/Enquiry.js'
import Notification from '../models/Notification.js'
import User from '../models/User.js'
import {
  findSupportMessageHistory,
  supportConversationIdSchema as conversationIdSchema,
  supportMessagePageQuerySchema as supportMessageQuerySchema,
} from '../utils/supportMessageHistory.js'

const router = Router()
const statuses = ['new', 'contacted', 'in_progress', 'completed', 'rejected']
const pendingEnquiryStatuses = ['pending_verification', 'new', 'contacted', 'in_progress']
const filterStatuses = [
  'pending_verification',
  ...statuses,
  'cancelled',
]
const defaultPageSize = 20
const maximumPageSize = 100
const listFields = 'name email phone projectType budget status createdAt emailVerified'
const detailFields = [
  'name',
  'email',
  'phone',
  'businessName',
  'projectType',
  'budget',
  'projectDescription',
  'status',
  'emailVerified',
  'emailVerifiedAt',
  'createdAt',
  'updatedAt',
].join(' ')

const listQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(filterStatuses).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(maximumPageSize).default(defaultPageSize),
}).strict()
const enquiryIdSchema = z.string().regex(/^[a-f\d]{24}$/i)
const statusSchema = z.object({
  status: z.enum(statuses),
}).strict()
const supportListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(['open', 'closed']).optional(),
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
}).strict()

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function parseEnquiryId(value, response) {
  const result = enquiryIdSchema.safeParse(value)
  if (!result.success) {
    response.status(400).json({ error: 'Invalid enquiry ID.' })
    return null
  }
  return result.data
}

router.use(authenticate, requireAdmin)

router.get('/dashboard', async (request, response) => {
  const [totalEnquiries, pendingEnquiries, customers, activities] = await Promise.all([
    Enquiry.countDocuments({}),
    Enquiry.countDocuments({ status: { $in: pendingEnquiryStatuses } }),
    User.countDocuments({ role: 'customer' }),
    Notification.find({ recipient: request.user._id })
      .select('title message type createdAt')
      .sort({ createdAt: -1, _id: -1 })
      .limit(8)
      .lean(),
  ])

  return response.json({
    summary: { totalEnquiries, pendingEnquiries, customers },
    activities: activities.map((activity) => ({
      id: String(activity._id),
      title: activity.title,
      message: activity.message,
      type: activity.type,
      createdAt: activity.createdAt,
    })),
  })
})

router.get('/support/conversations', async (request, response) => {
  const parsedQuery = supportListQuerySchema.safeParse(request.query)
  if (!parsedQuery.success) {
    return response.status(400).json({ error: 'Invalid support inbox filters.' })
  }

  const { search, status, page, limit } = parsedQuery.data
  const filter = { type: 'human' }
  if (status) filter.status = status
  if (search) {
    const matcher = new RegExp(escapeRegex(search), 'i')
    const matchingCustomers = await User.find({
      role: 'customer',
      $or: [{ name: matcher }, { email: matcher }],
    }).select('_id').lean()
    filter.$or = [
      { customer: { $in: matchingCustomers.map((customer) => customer._id) } },
      { 'lastMessage.text': matcher },
    ]
  }

  const [conversations, total] = await Promise.all([
    Conversation.find(filter)
      .select(
        'customer assignedAdmin enquiry status lastMessage lastMessageAt ' +
        'unreadAdminCount unreadCustomerCount createdAt updatedAt',
      )
      .populate('customer', 'name email')
      .populate('enquiry', 'projectType status createdAt')
      .sort({ lastMessageAt: -1, updatedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Conversation.countDocuments(filter),
  ])

  return response.json({
    conversations,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  })
})

router.get('/support/conversations/:conversationId/messages', async (request, response) => {
  const idResult = conversationIdSchema.safeParse(request.params.conversationId)
  const queryResult = supportMessageQuerySchema.safeParse(request.query)
  if (!idResult.success || !queryResult.success) {
    return response.status(400).json({ error: 'Invalid conversation history request.' })
  }

  const result = await findSupportMessageHistory(idResult.data, queryResult.data)
  if (!result) {
    return response.status(404).json({ error: 'Conversation not found.' })
  }
  if (result.invalidCursor) {
    return response.status(400).json({ error: 'Invalid message history cursor.' })
  }

  return response.json(result.history)
})

router.get('/enquiries', async (request, response) => {
  const parsedQuery = listQuerySchema.safeParse(request.query)
  if (!parsedQuery.success) {
    return response.status(400).json({ error: 'Invalid enquiry list filters.' })
  }

  const { search, status, page, limit } = parsedQuery.data
  const filter = {}
  if (status) filter.status = status
  if (search) {
    const matcher = new RegExp(escapeRegex(search), 'i')
    const phoneMatcher = search.replace(/[\s-]/g, '')
    filter.$or = [
      { name: matcher },
      { email: matcher },
      ...(phoneMatcher ? [{ phone: new RegExp(escapeRegex(phoneMatcher), 'i') }] : []),
    ]
  }

  const [enquiries, total] = await Promise.all([
    Enquiry.find(filter)
      .select(listFields)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Enquiry.countDocuments(filter),
  ])

  return response.json({
    enquiries,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  })
})

router.get('/enquiries/:enquiryId', async (request, response) => {
  const enquiryId = parseEnquiryId(request.params.enquiryId, response)
  if (!enquiryId) return

  const enquiry = await Enquiry.findById(enquiryId).select(detailFields).lean()
  if (!enquiry) {
    return response.status(404).json({ error: 'Enquiry not found.' })
  }

  return response.json({ enquiry })
})

router.patch('/enquiries/:enquiryId/status', requireCsrf, async (request, response) => {
  const enquiryId = parseEnquiryId(request.params.enquiryId, response)
  if (!enquiryId) return

  const parsedBody = statusSchema.safeParse(request.body)
  if (!parsedBody.success) {
    return response.status(400).json({ error: 'Invalid enquiry status.' })
  }

  const enquiry = await Enquiry.findOneAndUpdate(
    { _id: enquiryId, emailVerified: true },
    { $set: { status: parsedBody.data.status } },
    { returnDocument: 'after', runValidators: true },
  ).select(detailFields).lean()

  if (!enquiry) {
    return response.status(404).json({ error: 'Verified enquiry not found.' })
  }

  return response.json({ enquiry })
})

export default router
