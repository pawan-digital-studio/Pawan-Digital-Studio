import { z } from 'zod'
import Conversation from '../models/Conversation.js'
import Message from '../models/Message.js'

export const supportConversationIdSchema = z.string().regex(/^[a-f\d]{24}$/i)
export const supportMessagePageQuerySchema = z.object({
  before: supportConversationIdSchema.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(30),
}).strict()

export async function findSupportMessageHistory(
  conversationId,
  { before, limit },
  canReadConversation = () => true,
) {
  const conversation = await Conversation.findById(conversationId)
    .select('customer type')
    .lean()
  if (
    !conversation ||
    conversation.type !== 'human' ||
    !canReadConversation(conversation)
  ) return null

  const filter = { conversation: conversation._id }
  if (before) {
    const anchor = await Message.findOne({
      _id: before,
      conversation: conversation._id,
    }).select('createdAt').lean()
    if (!anchor) return { conversation, invalidCursor: true }

    filter.$or = [
      { createdAt: { $lt: anchor.createdAt } },
      { createdAt: anchor.createdAt, _id: { $lt: anchor._id } },
    ]
  }

  const results = await Message.find(filter)
    .select('sender senderRole text isRead readAt createdAt')
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit + 1)
    .lean()
  const hasMore = results.length > limit
  const page = results.slice(0, limit).reverse()

  return {
    conversation,
    history: {
      messages: page.map((message) => ({
        id: String(message._id),
        senderId: String(message.sender),
        senderRole: message.senderRole,
        text: message.text,
        isRead: message.isRead,
        readAt: message.readAt,
        createdAt: message.createdAt,
      })),
      hasMore,
      nextCursor: hasMore && page.length ? String(page[0]._id) : null,
    },
  }
}
