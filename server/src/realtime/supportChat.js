import { createHmac, randomUUID } from 'node:crypto'
import { Server } from 'socket.io'
import { z } from 'zod'
import { resolveSessionUser } from '../middleware/authenticate.js'
import Conversation from '../models/Conversation.js'
import Message from '../models/Message.js'
import { env } from '../config/env.js'
import { getDatabaseStatus, summarizeDatabaseError } from '../database.js'
import { isStaffRole } from '../utils/roles.js'

const conversationIdSchema = z.string().regex(/^[a-f\d]{24}$/i)
const joinPayloadSchema = z.object({ conversationId: conversationIdSchema }).strict()
const leavePayloadSchema = z.object({ conversationId: conversationIdSchema }).strict()
const readPayloadSchema = z.object({ conversationId: conversationIdSchema }).strict()
const typingPayloadSchema = z.object({
  conversationId: conversationIdSchema,
  isTyping: z.boolean(),
}).strict()
const messagePayloadSchema = z.object({
  conversationId: conversationIdSchema,
  text: z.string().max(4096),
}).strict()
const callIdSchema = z.string().uuid()
const callRequestSchema = z.object({
  conversationId: conversationIdSchema,
}).strict()
const callAcceptSchema = z.object({ callId: callIdSchema }).strict()
const callRejectSchema = z.object({
  callId: callIdSchema,
  reason: z.enum(['declined', 'media-unavailable']).optional(),
}).strict()
const callEndSchema = z.object({
  callId: callIdSchema,
  reason: z.enum(['ended', 'failed']).optional(),
}).strict()
const audioSdpSchema = z.string().min(1).max(32_000).refine(
  (sdp) => {
    const mediaSections = sdp.match(/^m=.*$/gim) || []
    return mediaSections.length === 1 && /^m=audio\s/m.test(sdp)
  },
)
const callOfferSchema = z.object({
  callId: callIdSchema,
  description: z.object({ type: z.literal('offer'), sdp: audioSdpSchema }).strict(),
}).strict()
const callAnswerSchema = z.object({
  callId: callIdSchema,
  description: z.object({ type: z.literal('answer'), sdp: audioSdpSchema }).strict(),
}).strict()
const iceCandidateSchema = z.object({
  candidate: z.string().min(1).max(2048).regex(/^candidate:/),
  sdpMid: z.string().max(256).nullable().optional(),
  sdpMLineIndex: z.number().int().min(0).max(255).nullable().optional(),
  usernameFragment: z.string().max(256).nullable().optional(),
}).strict()
const callIceSchema = z.object({
  callId: callIdSchema,
  candidate: z.union([iceCandidateSchema, z.null()]),
}).strict()

const messageRateWindows = new Map()
const typingRateWindows = new Map()
const conversationEventRateWindows = new Map()
const callRequestRateWindows = new Map()
const callSignalRateWindows = new Map()
const joinedConversationRooms = new Set()
const onlineUsers = new Map()
const adminInboxRoom = 'admin-inbox'
const supportCustomersRoom = 'support-customers'
const callRingTimeoutMs = 30_000
const maxRateLimitEntries = 5000

function iceServersForCall(callId) {
  const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }]
  if (!env.turn) return iceServers

  const expiresAt = Math.floor(Date.now() / 1000) + 60 * 60
  const username = `${expiresAt}:${callId}`
  const credential = createHmac('sha1', env.turn.sharedSecret)
    .update(username)
    .digest('base64')
  iceServers.push({
    urls: env.turn.urls,
    username,
    credential,
  })
  return iceServers
}

function getStoredSession(sessionStore, sessionId) {
  return new Promise((resolve, reject) => {
    sessionStore.get(sessionId, (error, session) => {
      if (error) return reject(error)
      return resolve(session)
    })
  })
}

function requireDatabaseReady() {
  const databaseStatus = getDatabaseStatus()
  if (databaseStatus.connected) return

  const error = new Error(`MongoDB is ${databaseStatus.state}.`)
  error.code = 'DATABASE_NOT_CONNECTED'
  throw error
}

function withValidationStage(error, stage) {
  const contextualError = new Error(
    error instanceof Error ? error.message : 'Support session validation failed.',
    { cause: error },
  )
  contextualError.name = error?.name || 'Error'
  contextualError.code = error?.code
  contextualError.supportChatStage = stage
  return contextualError
}

async function getSocketUser(socket, sessionStore) {
  const sessionId = socket.request.sessionID
  if (!sessionId) return null

  let stage = 'database-readiness'
  try {
    requireDatabaseReady()

    stage = 'session-store-read'
    const storedSession = await getStoredSession(sessionStore, sessionId)
    if (
      !storedSession ||
      storedSession.userId !== socket.data.userId ||
      storedSession.sessionVersion !== socket.data.sessionVersion
    ) {
      return null
    }

    stage = 'user-record-lookup'
    const user = await resolveSessionUser(storedSession)
    if (
      !user ||
      String(user._id) !== socket.data.userId ||
      user.role !== socket.data.role
    ) {
      return null
    }

    return user
  } catch (error) {
    throw withValidationStage(error, stage)
  }
}

function conversationRoom(conversationId) {
  return `support-conversation:${conversationId}`
}

function isParticipant(user, conversation) {
  if (!conversation || conversation.type !== 'human') return false
  return isStaffRole(user.role) ||
    (user.role === 'customer' && String(conversation.customer) === String(user._id))
}

async function findAuthorizedConversation(user, conversationId) {
  const conversation = await Conversation.findById(conversationId)
    .select('customer type status unreadAdminCount unreadCustomerCount')
    .lean()
  return isParticipant(user, conversation) ? conversation : null
}

function acknowledge(ack, result) {
  if (typeof ack === 'function') ack(result)
}

export function consumeRateLimit(store, key, limit, windowMs, now = Date.now()) {
  let window = store.get(key)
  if (!window || now >= window.resetAt) {
    if (!window && store.size >= maxRateLimitEntries) {
      for (const [entryKey, entry] of store) {
        if (entry.resetAt <= now) store.delete(entryKey)
      }
      if (store.size >= maxRateLimitEntries) return false
    }
    window = { count: 0, resetAt: now + windowMs }
  }
  if (window.count >= limit) {
    store.set(key, window)
    return false
  }

  window.count += 1
  store.set(key, window)
  return true
}

function getOnlineStaffCount() {
  let count = 0
  for (const user of onlineUsers.values()) {
    if (isStaffRole(user.role)) count += user.count
  }
  return count
}

function emitRoomPresence(io, room) {
  const memberIds = io.sockets.adapter.rooms.get(room)
  if (!memberIds?.size) {
    joinedConversationRooms.delete(room)
    return
  }

  joinedConversationRooms.add(room)
  const customerOnline = [...memberIds].some((id) => (
    io.sockets.sockets.get(id)?.data.role === 'customer'
  ))
  io.to(room).emit('support:presence', {
    role: 'admin',
    online: getOnlineStaffCount() > 0,
  })
  io.to(room).emit('support:presence', {
    role: 'customer',
    online: customerOnline,
  })
}

function emitTeamPresence(io) {
  io.to(supportCustomersRoom).emit('support:team-presence', {
    online: getOnlineStaffCount() > 0,
  })
}

function setUserOnline(io, socket, online) {
  const { userId, role } = socket.data
  const current = onlineUsers.get(userId)
  const wasTeamOnline = getOnlineStaffCount() > 0
  if (online) {
    if (socket.data.presenceRegistered) return
    socket.data.presenceRegistered = true
    const count = (current?.count || 0) + 1
    onlineUsers.set(userId, { count, role })
    if (count === 1 && role === 'customer') {
      io.to(adminInboxRoom).emit('support:customer-presence', {
        customerId: userId,
        online: true,
      })
    }
    if (count === 1 && isStaffRole(role)) {
      for (const room of joinedConversationRooms) emitRoomPresence(io, room)
    }
    if (wasTeamOnline !== (getOnlineStaffCount() > 0)) emitTeamPresence(io)
    return
  }

  if (!socket.data.presenceRegistered) return
  socket.data.presenceRegistered = false
  const count = Math.max(0, (current?.count || 1) - 1)
  if (count) {
    onlineUsers.set(userId, { count, role })
  } else {
    onlineUsers.delete(userId)
    if (role === 'customer') {
      io.to(adminInboxRoom).emit('support:customer-presence', {
        customerId: userId,
        online: false,
      })
    }
    if (isStaffRole(role)) {
      for (const room of joinedConversationRooms) emitRoomPresence(io, room)
    }
  }
  if (wasTeamOnline !== (getOnlineStaffCount() > 0)) emitTeamPresence(io)
}

function serializeMessage(message) {
  return {
    id: String(message._id),
    conversationId: String(message.conversation),
    senderId: String(message.sender),
    senderRole: message.senderRole,
    text: message.text,
    isRead: message.isRead,
    readAt: message.readAt,
    createdAt: message.createdAt,
  }
}

function stripControlCharacters(value) {
  let result = ''
  for (const character of value) {
    const code = character.codePointAt(0)
    if (
      code <= 8 ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) continue
    result += character
  }
  return result
}

function logSocketFailure(eventName, error) {
  const details = error?.name?.startsWith('Mongo')
    ? summarizeDatabaseError(error)
    : {
      name: error?.name || 'Error',
      code: error?.code || 'UNKNOWN',
    }
  console.error('Support chat socket operation failed.', {
    event: eventName,
    stage: error?.supportChatStage || null,
    database: getDatabaseStatus(),
    error: details,
  })
}

export function attachSupportChat(httpServer, sessionMiddleware, sessionStore) {
  const io = new Server(httpServer, {
    path: '/api/socket.io',
    cors: {
      origin(origin, callback) {
        if (!origin || origin === env.clientOrigin) return callback(null, true)
        return callback(new Error('Origin is not allowed.'))
      },
      credentials: true,
    },
    allowRequest(request, callback) {
      const origin = request.headers.origin
      callback(null, !origin || origin === env.clientOrigin)
    },
    maxHttpBufferSize: 64 * 1024,
  })

  io.engine.use((request, response, next) => {
    sessionMiddleware(request, response, (error) => {
      if (error) {
        logSocketFailure('session:middleware', error)
        return next(error)
      }
      return next()
    })
  })
  const activeCalls = new Map()
  const callByUser = new Map()

  function finishCall(call, reason) {
    if (!call || activeCalls.get(call.id) !== call) return
    clearTimeout(call.timer)
    activeCalls.delete(call.id)
    for (const userId of [call.customerId, call.adminId]) {
      if (callByUser.get(userId) === call.id) callByUser.delete(userId)
    }

    const payload = {
      callId: call.id,
      conversationId: call.conversationId,
      reason,
    }
    for (const socketId of [call.customerSocketId, call.adminSocketId]) {
      const participant = io.sockets.sockets.get(socketId)
      if (!participant) continue
      if (participant.data.callId === call.id) participant.data.callId = null
      participant.emit('call:ended', payload)
    }
  }

  function callParticipant(call, socket, user) {
    if (
      user.role === 'customer' &&
      user.id === call.customerId &&
      socket.id === call.customerSocketId
    ) return 'customer'
    if (
      isStaffRole(user.role) &&
      user.id === call.adminId &&
      socket.id === call.adminSocketId
    ) return 'admin'
    return null
  }

  function registerCallSignal(socket, eventName, schema, permittedRole) {
    socket.on(eventName, async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (!consumeRateLimit(callSignalRateWindows, user.id, 100, 10_000)) {
          return acknowledge(ack, { ok: false, error: 'Too many call signaling events.' })
        }
        const parsed = schema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Invalid call signaling payload.' })
        }

        const call = activeCalls.get(parsed.data.callId)
        const participant = call && callParticipant(call, socket, user)
        if (!call || call.status !== 'active' || !participant) {
          return acknowledge(ack, { ok: false, error: 'Call not found.' })
        }
        if (permittedRole && participant !== permittedRole) {
          return acknowledge(ack, { ok: false, error: 'Call signaling is not permitted.' })
        }

        const targetId = participant === 'customer'
          ? call.adminSocketId
          : call.customerSocketId
        const target = io.sockets.sockets.get(targetId)
        if (!target || target.data.callId !== call.id) {
          finishCall(call, 'disconnected')
          return acknowledge(ack, { ok: false, error: 'The other participant disconnected.' })
        }

        const signal = eventName === 'call:ice'
          ? { callId: call.id, candidate: parsed.data.candidate }
          : { callId: call.id, description: parsed.data.description }
        target.emit(eventName, signal)
        return acknowledge(ack, { ok: true })
      } catch (error) {
        logSocketFailure(eventName, error)
        return acknowledge(ack, { ok: false, error: 'Call signaling failed.' })
      }
    })
  }

  io.use(async (socket, next) => {
    let stage = 'database-readiness'
    try {
      requireDatabaseReady()
      stage = 'user-record-lookup'
      const user = await resolveSessionUser(socket.request.session)
      if (!user || !socket.request.sessionID) {
        return next(new Error('Authentication required.'))
      }

      stage = 'session-store-read'
      const persistedSession = await getStoredSession(sessionStore, socket.request.sessionID)
      if (
        !persistedSession ||
        persistedSession.userId !== String(user._id) ||
        persistedSession.sessionVersion !== user.sessionVersion ||
        !['customer', 'admin', 'owner'].includes(user.role)
      ) {
        return next(new Error('Authentication required.'))
      }

      socket.data.userId = String(user._id)
      socket.data.role = user.role
      socket.data.sessionVersion = user.sessionVersion
      socket.data.conversations = new Set()
      return next()
    } catch (error) {
      logSocketFailure('connect', withValidationStage(error, stage))
      return next(new Error('Support chat is unavailable.'))
    }
  })

  io.on('connection', (socket) => {
    setUserOnline(io, socket, true)
    if (isStaffRole(socket.data.role)) {
      socket.join(adminInboxRoom)
      for (const [customerId, customer] of onlineUsers) {
        if (customer.role === 'customer') {
          socket.emit('support:customer-presence', {
            customerId,
            online: true,
          })
        }
      }
    } else if (socket.data.role === 'customer') {
      socket.join(supportCustomersRoom)
      socket.emit('support:team-presence', {
        online: getOnlineStaffCount() > 0,
      })
    }

    socket.on('call:request', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (user.role !== 'customer') {
          return acknowledge(ack, { ok: false, error: 'Only customers can request support calls.' })
        }
        if (!consumeRateLimit(callRequestRateWindows, user.id, 5, 60_000)) {
          return acknowledge(ack, {
            ok: false,
            status: 'busy',
            error: 'Too many call requests. Please wait a moment.',
          })
        }

        const parsed = callRequestSchema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Invalid call request.' })
        }
        if (
          !socket.data.conversations.has(parsed.data.conversationId) ||
          socket.data.callId ||
          callByUser.has(user.id)
        ) {
          return acknowledge(ack, {
            ok: false,
            status: 'busy',
            error: 'Join an available support conversation before calling.',
          })
        }

        const conversation = await findAuthorizedConversation(
          user,
          parsed.data.conversationId,
        )
        if (!conversation || conversation.status !== 'open') {
          return acknowledge(ack, { ok: false, error: 'Conversation not found.' })
        }

        const connectedAdmins = [...io.sockets.sockets.values()].filter(
          (candidate) => candidate.connected && isStaffRole(candidate.data.role),
        )
        const adminSocket = connectedAdmins.find(
          (candidate) => !callByUser.has(candidate.data.userId),
        )
        if (!adminSocket) {
          const status = connectedAdmins.length ? 'busy' : 'offline'
          return acknowledge(ack, {
            ok: false,
            status,
            error: status === 'busy'
              ? 'All available administrators are on calls. Please try again shortly.'
              : 'No administrator is online right now. Please try again later.',
          })
        }

        const callId = randomUUID()
        const iceServers = iceServersForCall(callId)
        const call = {
          id: callId,
          conversationId: parsed.data.conversationId,
          customerId: user.id,
          customerSocketId: socket.id,
          adminId: adminSocket.data.userId,
          adminSocketId: adminSocket.id,
          status: 'ringing',
          iceServers,
          timer: null,
          startedAt: null,
        }
        activeCalls.set(callId, call)
        callByUser.set(call.customerId, callId)
        callByUser.set(call.adminId, callId)
        socket.data.callId = callId
        adminSocket.data.callId = callId
        call.timer = setTimeout(() => finishCall(call, 'timeout'), callRingTimeoutMs)
        call.timer.unref?.()

        acknowledge(ack, {
          ok: true,
          status: 'ringing',
          callId,
          iceServers,
        })
        adminSocket.emit('call:incoming', {
          callId,
          conversationId: call.conversationId,
          customerName: user.name,
          iceServers,
        })
      } catch (error) {
        logSocketFailure('call:request', error)
        return acknowledge(ack, { ok: false, error: 'Could not start the support call.' })
      }
    })

    socket.on('call:accept', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (!isStaffRole(user.role)) {
          return acknowledge(ack, { ok: false, error: 'Only administrators can accept support calls.' })
        }
        const parsed = callAcceptSchema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Invalid call acceptance.' })
        }

        const call = activeCalls.get(parsed.data.callId)
        if (
          !call ||
          call.status !== 'ringing' ||
          call.adminId !== user.id ||
          call.adminSocketId !== socket.id ||
          socket.data.callId !== call.id
        ) {
          return acknowledge(ack, { ok: false, error: 'This call is no longer available.' })
        }

        const customerSocket = io.sockets.sockets.get(call.customerSocketId)
        const customer = customerSocket
          ? await getSocketUser(customerSocket, sessionStore)
          : null
        const conversation = await findAuthorizedConversation(user, call.conversationId)
        if (!customer || customer.id !== call.customerId || !conversation || conversation.status !== 'open') {
          finishCall(call, 'disconnected')
          return acknowledge(ack, { ok: false, error: 'The caller or conversation is no longer available.' })
        }

        clearTimeout(call.timer)
        call.status = 'active'
        call.startedAt = new Date()
        const event = {
          callId: call.id,
          conversationId: call.conversationId,
          startedAt: call.startedAt,
          iceServers: call.iceServers,
        }
        customerSocket.emit('call:accepted', event)
        socket.emit('call:accepted', event)
        return acknowledge(ack, { ok: true, ...event })
      } catch (error) {
        logSocketFailure('call:accept', error)
        return acknowledge(ack, { ok: false, error: 'Could not accept the support call.' })
      }
    })

    socket.on('call:reject', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (!isStaffRole(user.role)) {
          return acknowledge(ack, { ok: false, error: 'Only administrators can reject support calls.' })
        }
        const parsed = callRejectSchema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Invalid call rejection.' })
        }
        const call = activeCalls.get(parsed.data.callId)
        if (
          !call ||
          call.status !== 'ringing' ||
          call.adminId !== user.id ||
          call.adminSocketId !== socket.id
        ) {
          return acknowledge(ack, { ok: false, error: 'This call is no longer available.' })
        }

        finishCall(call, parsed.data.reason || 'declined')
        return acknowledge(ack, { ok: true })
      } catch (error) {
        logSocketFailure('call:reject', error)
        return acknowledge(ack, { ok: false, error: 'Could not reject the support call.' })
      }
    })

    socket.on('call:end', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        const parsed = callEndSchema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Invalid call end request.' })
        }
        const call = activeCalls.get(parsed.data.callId)
        if (!call || !callParticipant(call, socket, user)) {
          return acknowledge(ack, { ok: false, error: 'Call not found.' })
        }

        finishCall(call, parsed.data.reason || 'ended')
        return acknowledge(ack, { ok: true })
      } catch (error) {
        logSocketFailure('call:end', error)
        return acknowledge(ack, { ok: false, error: 'Could not end the call.' })
      }
    })

    registerCallSignal(socket, 'call:offer', callOfferSchema, 'customer')
    registerCallSignal(socket, 'call:answer', callAnswerSchema, 'admin')
    registerCallSignal(socket, 'call:ice', callIceSchema, null)

    socket.on('conversation:join', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (!consumeRateLimit(conversationEventRateWindows, user.id, 60, 60_000)) {
          return acknowledge(ack, { ok: false, error: 'Too many conversation events. Please wait.' })
        }
        const parsed = joinPayloadSchema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Invalid conversation request.' })
        }

        const conversation = await findAuthorizedConversation(
          user,
          parsed.data.conversationId,
        )
        if (
          !conversation ||
          (conversation.status !== 'open' && !isStaffRole(user.role))
        ) {
          return acknowledge(ack, { ok: false, error: 'Conversation not found.' })
        }

        const room = conversationRoom(parsed.data.conversationId)
        socket.join(room)
        socket.data.conversations.add(parsed.data.conversationId)
        emitRoomPresence(io, room)
        return acknowledge(ack, {
          ok: true,
          conversationId: parsed.data.conversationId,
          teamOnline: getOnlineStaffCount() > 0,
        })
      } catch (error) {
        logSocketFailure('conversation:join', error)
        return acknowledge(ack, { ok: false, error: 'Could not open this conversation.' })
      }
    })

    socket.on('conversation:leave', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (!consumeRateLimit(conversationEventRateWindows, user.id, 60, 60_000)) {
          return acknowledge(ack, { ok: false, error: 'Too many conversation events. Please wait.' })
        }
        const parsed = leavePayloadSchema.safeParse(payload)
        if (!parsed.success || !socket.data.conversations.has(parsed.data.conversationId)) {
          return acknowledge(ack, { ok: false, error: 'Invalid conversation request.' })
        }
        const room = conversationRoom(parsed.data.conversationId)
        socket.leave(room)
        socket.data.conversations.delete(parsed.data.conversationId)
        emitRoomPresence(io, room)
        return acknowledge(ack, { ok: true })
      } catch (error) {
        logSocketFailure('conversation:leave', error)
        return acknowledge(ack, { ok: false, error: 'Could not leave this conversation.' })
      }
    })

    socket.on('message:send', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        const parsed = messagePayloadSchema.safeParse(payload)
        if (!parsed.success) {
          return acknowledge(ack, { ok: false, error: 'Message is invalid or too long.' })
        }
        const conversationId = parsed.data.conversationId
        if (!socket.data.conversations.has(conversationId)) {
          return acknowledge(ack, { ok: false, error: 'Join the conversation before sending.' })
        }
        if (!consumeRateLimit(messageRateWindows, user.id, 20, 60_000)) {
          return acknowledge(ack, {
            ok: false,
            error: 'You are sending messages too quickly. Please wait a moment.',
          })
        }

        const text = stripControlCharacters(
          parsed.data.text.replace(/\r\n?/g, '\n'),
        ).trim()
        if (!text || text.length > 2000) {
          return acknowledge(ack, { ok: false, error: 'Message must contain 1–2000 characters.' })
        }

        const conversation = await findAuthorizedConversation(user, conversationId)
        if (!conversation || conversation.status !== 'open') {
          return acknowledge(ack, { ok: false, error: 'Conversation not found.' })
        }

        const message = await Message.create({
          conversation: conversation._id,
          sender: user._id,
          senderRole: user.role,
          text,
        })
        const unreadField = user.role === 'customer'
          ? 'unreadAdminCount'
          : 'unreadCustomerCount'
        const lastMessage = {
          sender: user._id,
          senderRole: user.role,
          text,
          createdAt: message.createdAt,
        }
        const updatedConversation = await Conversation.findOneAndUpdate(
          { _id: conversation._id, type: 'human', status: 'open' },
          {
            $set: {
              lastMessageAt: message.createdAt,
              lastMessage,
            },
            $inc: { [unreadField]: 1 },
          },
          { returnDocument: 'after', runValidators: true },
        ).select('unreadAdminCount unreadCustomerCount lastMessageAt').lean()
        if (!updatedConversation) {
          throw new Error('Support conversation could not be updated after saving a message.')
        }

        const messageData = serializeMessage(message)
        io.to(conversationRoom(conversationId)).emit('message:new', messageData)
        io.to(adminInboxRoom).emit('support:conversation-updated', {
          conversationId,
          lastMessage,
          unreadAdminCount: updatedConversation.unreadAdminCount,
          lastMessageAt: updatedConversation.lastMessageAt,
        })
        return acknowledge(ack, { ok: true, messageId: String(message._id) })
      } catch (error) {
        logSocketFailure('message:send', error)
        return acknowledge(ack, { ok: false, error: 'Message could not be sent.' })
      }
    })

    socket.on('typing:update', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        const parsed = typingPayloadSchema.safeParse(payload)
        if (!parsed.success || !socket.data.conversations.has(parsed.data.conversationId)) {
          return acknowledge(ack, { ok: false, error: 'Invalid conversation request.' })
        }
        if (!consumeRateLimit(typingRateWindows, user.id, 12, 1000)) {
          return acknowledge(ack, { ok: false, error: 'Typing updates are too frequent.' })
        }
        const conversation = await findAuthorizedConversation(
          user,
          parsed.data.conversationId,
        )
        if (!conversation || conversation.status !== 'open') {
          return acknowledge(ack, { ok: false, error: 'Conversation not found.' })
        }

        socket.to(conversationRoom(parsed.data.conversationId)).emit('typing:update', {
          conversationId: parsed.data.conversationId,
          role: user.role,
          isTyping: parsed.data.isTyping,
        })
        return acknowledge(ack, { ok: true })
      } catch (error) {
        logSocketFailure('typing:update', error)
        return acknowledge(ack, { ok: false, error: 'Typing status could not be updated.' })
      }
    })

    socket.on('messages:read', async (payload, ack) => {
      try {
        const user = await getSocketUser(socket, sessionStore)
        if (!user) {
          acknowledge(ack, { ok: false, error: 'Authentication required.' })
          return socket.disconnect(true)
        }
        if (!consumeRateLimit(conversationEventRateWindows, user.id, 60, 60_000)) {
          return acknowledge(ack, { ok: false, error: 'Too many conversation events. Please wait.' })
        }
        const parsed = readPayloadSchema.safeParse(payload)
        if (!parsed.success || !socket.data.conversations.has(parsed.data.conversationId)) {
          return acknowledge(ack, { ok: false, error: 'Invalid conversation request.' })
        }
        const conversation = await findAuthorizedConversation(
          user,
          parsed.data.conversationId,
        )
        if (!conversation) {
          return acknowledge(ack, { ok: false, error: 'Conversation not found.' })
        }

        const readAt = new Date()
        const senderRole = user.role === 'customer' ? 'admin' : 'customer'
        const senderRoleFilter = user.role === 'customer'
          ? { $in: ['admin', 'owner'] }
          : 'customer'
        const result = await Message.updateMany(
          {
            conversation: conversation._id,
            senderRole: senderRoleFilter,
            isRead: false,
          },
          { $set: { isRead: true, readAt } },
        )
        const unreadField = user.role === 'customer'
          ? 'unreadCustomerCount'
          : 'unreadAdminCount'
        if (result.modifiedCount > 0) {
          await Conversation.updateOne(
            { _id: conversation._id },
            [{
              $set: {
                [unreadField]: {
                  $max: [
                    0,
                    {
                      $subtract: [
                        { $ifNull: [`$${unreadField}`, 0] },
                        result.modifiedCount,
                      ],
                    },
                  ],
                },
                updatedAt: readAt,
              },
            }],
            { updatePipeline: true },
          )
        }

        const readEvent = {
          conversationId: parsed.data.conversationId,
          readerRole: user.role,
          senderRole,
          readAt,
          count: result.modifiedCount,
        }
        io.to(conversationRoom(parsed.data.conversationId)).emit('messages:read', readEvent)
        io.to(adminInboxRoom).emit('support:conversation-read', {
          conversationId: parsed.data.conversationId,
          unreadAdminCount: isStaffRole(user.role)
            ? Math.max(0, (conversation.unreadAdminCount || 0) - result.modifiedCount)
            : conversation.unreadAdminCount || 0,
        })
        return acknowledge(ack, { ok: true, readAt, count: result.modifiedCount })
      } catch (error) {
        logSocketFailure('messages:read', error)
        return acknowledge(ack, { ok: false, error: 'Read status could not be updated.' })
      }
    })

    socket.on('disconnect', () => {
      const call = activeCalls.get(socket.data.callId)
      if (call) finishCall(call, 'disconnected')
      setUserOnline(io, socket, false)
      for (const conversationId of socket.data.conversations) {
        const room = conversationRoom(conversationId)
        emitRoomPresence(io, room)
      }
    })
  })

  const sessionValidationInterval = setInterval(async () => {
    const activeSockets = [...io.sockets.sockets.values()]
    await Promise.all(activeSockets.map(async (socket) => {
      try {
        if (!(await getSocketUser(socket, sessionStore))) socket.disconnect(true)
      } catch (error) {
        logSocketFailure('session:validate', error)
        socket.disconnect(true)
      }
    }))
  }, 60_000)
  sessionValidationInterval.unref?.()
  httpServer.once('close', () => clearInterval(sessionValidationInterval))

  return io
}
