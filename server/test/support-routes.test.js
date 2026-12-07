import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { after, before, test } from 'node:test'

process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.CLIENT_ORIGIN = 'http://localhost:5173'
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/pds-support-routes-test'
process.env.SESSION_SECRET = 'test-only-session-secret-that-is-long-enough'
process.env.TURN_URLS = 'turn:turn.example.test:3478,turns:turn.example.test:5349'
process.env.TURN_SHARED_SECRET = 'test-only-turn-shared-secret-never-returned'

const [
  { default: session },
  { default: mongoose },
  { default: User },
  { default: Conversation },
  { default: Enquiry },
  { default: Message },
  { default: argon2 },
  { createApp },
  { attachSupportChat, consumeRateLimit },
  { io: createSocketClient },
] = await Promise.all([
  import('express-session'),
  import('mongoose'),
  import('../src/models/User.js'),
  import('../src/models/Conversation.js'),
  import('../src/models/Enquiry.js'),
  import('../src/models/Message.js'),
  import('argon2'),
  import('../src/app.js'),
  import('../src/realtime/supportChat.js'),
  import('socket.io-client'),
])

let server
let ioServer
let sessionStore
let baseUrl
let previousReadyState

before(async () => {
  previousReadyState = mongoose.connection.readyState
  mongoose.connection.readyState = 1
  sessionStore = new session.MemoryStore()
  const app = createApp(sessionStore)
  server = app.listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  ioServer = attachSupportChat(server, app.locals.apiSession, sessionStore)
  baseUrl = `http://127.0.0.1:${server.address().port}`
})

after(async () => {
  await new Promise((resolve, reject) => {
    ioServer.close((error) => error ? reject(error) : resolve())
  })
  mongoose.connection.readyState = previousReadyState
})

function queryResult(value) {
  return {
    select() { return this },
    sort() { return this },
    limit() { return this },
    skip() { return this },
    populate() { return this },
    lean() { return this },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject)
    },
  }
}

async function login(email, password) {
  const csrfResponse = await fetch(`${baseUrl}/api/auth/csrf`)
  const csrfCookie = csrfResponse.headers.get('set-cookie').split(';')[0]
  const { csrfToken } = await csrfResponse.json()
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: csrfCookie,
      'X-CSRF-Token': csrfToken,
    },
    body: JSON.stringify({ email, password }),
  })
  assert.equal(loginResponse.status, 200)
  return {
    cookie: loginResponse.headers.get('set-cookie').split(';')[0],
    csrfToken: (await loginResponse.json()).csrfToken,
  }
}

function connectSocket(cookie, beforeConnect) {
  const socket = createSocketClient(baseUrl, {
    autoConnect: false,
    path: '/api/socket.io',
    reconnection: false,
    ...(cookie ? { extraHeaders: { Cookie: cookie } } : {}),
  })
  beforeConnect?.(socket)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.disconnect()
      reject(new Error('Timed out waiting for support socket authentication.'))
    }, 3000)
    socket.once('connect', () => {
      clearTimeout(timer)
      resolve(socket)
    })
    socket.once('connect_error', (error) => {
      clearTimeout(timer)
      resolve({ socket, error })
    })
    socket.connect()
  })
}

function emitWithAck(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve))
}

function waitForSocketEvent(socket, eventName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handleEvent)
      reject(new Error(`Timed out waiting for ${eventName}.`))
    }, 3000)
    const handleEvent = (payload) => {
      clearTimeout(timer)
      resolve(payload)
    }
    socket.once(eventName, handleEvent)
  })
}

test('socket rate-limit windows prune expired users and stay bounded', () => {
  const expiredWindows = new Map(
    Array.from({ length: 5000 }, (_, index) => [
      `expired-${index}`,
      { count: 1, resetAt: 1 },
    ]),
  )
  assert.equal(consumeRateLimit(expiredWindows, 'new-user', 2, 1000, 2), true)
  assert.equal(expiredWindows.size, 1)

  const activeWindows = new Map(
    Array.from({ length: 5000 }, (_, index) => [
      `active-${index}`,
      { count: 1, resetAt: 100 },
    ]),
  )
  assert.equal(consumeRateLimit(activeWindows, 'new-user', 2, 1000, 2), false)
  assert.equal(activeWindows.size, 5000)
})

test('support conversations persist and message history is isolated to authorized users', async (context) => {
  const password = 'Correct Horse Battery 123!'
  const passwordHash = await argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 1024,
    timeCost: 1,
  })
  const customerOne = {
    _id: '65f000000000000000000011',
    id: '65f000000000000000000011',
    name: 'Taylor Customer',
    email: 'taylor@example.test',
    role: 'customer',
    accountStatus: 'active',
    emailVerified: true,
    sessionVersion: 0,
    passwordHash,
  }
  const customerTwo = {
    ...customerOne,
    _id: '65f000000000000000000012',
    id: '65f000000000000000000012',
    email: 'other@example.test',
  }
  const adminUser = {
    ...customerOne,
    _id: '65f000000000000000000013',
    id: '65f000000000000000000013',
    name: 'Studio Admin',
    email: 'admin@example.test',
    role: 'admin',
  }
  const ownerUser = {
    ...customerOne,
    _id: '65f000000000000000000014',
    id: '65f000000000000000000014',
    name: 'Studio Owner',
    email: 'owner@example.test',
    role: 'owner',
  }
  const users = new Map([
    [customerOne.email, customerOne],
    [customerTwo.email, customerTwo],
    [adminUser.email, adminUser],
    [ownerUser.email, ownerUser],
  ])
  const usersById = new Map([
    [customerOne.id, customerOne],
    [customerTwo.id, customerTwo],
    [adminUser.id, adminUser],
    [ownerUser.id, ownerUser],
  ])
  const conversations = new Map()
  const messages = new Map()
  context.mock.method(User, 'findOne', (filter) => queryResult(users.get(filter.email) || null))
  context.mock.method(User, 'findById', (id) => queryResult(usersById.get(String(id)) || null))
  context.mock.method(Enquiry, 'findOne', () => queryResult(null))
  context.mock.method(Enquiry, 'findOneAndUpdate', () => queryResult(null))
  context.mock.method(Conversation, 'findOne', (filter) => {
    const conversation = [...conversations.values()].find((item) => (
      item.customer === String(filter.customer) &&
      item.type === filter.type &&
      item.status === filter.status
    ))
    return queryResult(conversation || null)
  })
  context.mock.method(Conversation, 'create', async (data) => {
    const conversation = {
      ...data,
      _id: data.customer === customerOne.id
        ? '65f000000000000000000021'
        : '65f000000000000000000022',
      unreadCustomerCount: 0,
      unreadAdminCount: 0,
      updatedAt: new Date(),
    }
    conversations.set(String(conversation._id), conversation)
    return conversation
  })
  context.mock.method(Conversation, 'findById', (id) => (
    queryResult(conversations.get(String(id)) || null)
  ))
  context.mock.method(User, 'find', () => queryResult([{
    _id: customerOne.id,
  }]))
  context.mock.method(Conversation, 'find', () => queryResult([{
    ...conversations.get('65f000000000000000000021'),
    customer: {
      _id: customerOne.id,
      name: customerOne.name,
      email: customerOne.email,
    },
    enquiry: null,
  }]))
  context.mock.method(Conversation, 'countDocuments', async () => 1)
  context.mock.method(Conversation, 'findOneAndUpdate', (filter, update) => {
    const conversation = conversations.get(String(filter._id))
    if (conversation) {
      Object.assign(conversation, update.$set)
      if (update.$inc) {
        for (const [field, value] of Object.entries(update.$inc)) {
          conversation[field] = (conversation[field] || 0) + value
        }
      }
    }
    return queryResult(conversation || null)
  })
  let modifiedMessagesCount = 0
  context.mock.method(Conversation, 'updateOne', async (filter, update, options) => {
    assert.equal(options.updatePipeline, true)
    assert.equal(update.length, 1)
    const conversation = conversations.get(String(filter._id))
    const fields = update[0].$set
    const unreadField = Object.keys(fields).find((field) => field !== 'updatedAt')
    const decrement = fields[unreadField].$max[1].$subtract[1]
    assert.equal(decrement, modifiedMessagesCount)
    if (conversation) {
      conversation[unreadField] = Math.max(
        0,
        (conversation[unreadField] || 0) - decrement,
      )
      conversation.updatedAt = fields.updatedAt
    }
    return { matchedCount: conversation ? 1 : 0, modifiedCount: conversation ? 1 : 0 }
  })
  context.mock.method(Message, 'create', async (data) => {
    const key = String(data.conversation)
    const existing = messages.get(key) || []
    const message = {
      ...data,
      _id: `65f0000000000000000000${32 + existing.length}`,
      isRead: false,
      readAt: null,
      createdAt: new Date(Date.now() + existing.length * 1000),
    }
    messages.set(key, [...existing, message])
    return message
  })
  context.mock.method(Message, 'updateMany', async (filter, update) => {
    modifiedMessagesCount = 0
    for (const message of messages.get(String(filter.conversation)) || []) {
      const senderRoleMatches = typeof filter.senderRole === 'string'
        ? message.senderRole === filter.senderRole
        : filter.senderRole.$in.includes(message.senderRole)
      if (senderRoleMatches && !message.isRead) {
        Object.assign(message, update.$set)
        modifiedMessagesCount += 1
      }
    }
    return { modifiedCount: modifiedMessagesCount }
  })
  context.mock.method(Message, 'findOne', (filter) => {
    const item = (messages.get(String(filter.conversation)) || []).find(
      (message) => String(message._id) === String(filter._id),
    )
    return queryResult(item || null)
  })
  context.mock.method(Message, 'find', (filter) => {
    let items = [...(messages.get(String(filter.conversation)) || [])]
    if (filter.$or) {
      const anchorId = String(filter.$or[1]._id.$lt)
      const anchor = items.find((item) => String(item._id) === anchorId)
      items = items.filter((item) => item.createdAt < anchor.createdAt)
    }
    let limit = items.length
    return {
      select() { return this },
      sort() { return this },
      limit(value) { limit = value; return this },
      lean() {
        return items
          .sort((left, right) => right.createdAt - left.createdAt)
          .slice(0, limit)
      },
    }
  })

  const customerOneSession = await login(customerOne.email, password)
  const customerTwoSession = await login(customerTwo.email, password)
  const adminSession = await login(adminUser.email, password)
  const ownerSession = await login(ownerUser.email, password)
  const assistantInvalidRequest = await fetch(`${baseUrl}/api/assistant`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  })
  assert.equal(assistantInvalidRequest.status, 400)
  const currentConversationResponse = await fetch(
    `${baseUrl}/api/support/conversations/current`,
    { headers: { Cookie: customerOneSession.cookie } },
  )
  assert.equal(currentConversationResponse.status, 200)
  assert.deepEqual(await currentConversationResponse.json(), { conversation: null })

  const createResponse = await fetch(`${baseUrl}/api/support/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: customerOneSession.cookie,
      'X-CSRF-Token': customerOneSession.csrfToken,
    },
    body: JSON.stringify({}),
  })
  assert.equal(createResponse.status, 201)
  const createdBody = await createResponse.json()
  const conversationId = createdBody.conversation.id
  assert.equal(conversations.size, 1)
  assert.equal(conversations.get(conversationId).status, 'open')
  assert.equal(conversations.get(conversationId).type, 'human')

  const unauthenticated = await connectSocket()
  assert.ok(unauthenticated.error)
  assert.match(unauthenticated.error.message, /Authentication required/)
  unauthenticated.socket.close()

  const connectedState = mongoose.connection.readyState
  mongoose.connection.readyState = 0
  const unavailableSocket = await connectSocket(customerOneSession.cookie)
  assert.ok(unavailableSocket.error)
  assert.match(unavailableSocket.error.message, /Support chat is unavailable/)
  unavailableSocket.socket.close()
  mongoose.connection.readyState = connectedState

  const socket = await connectSocket(customerOneSession.cookie)
  assert.equal(socket.connected, true)
  const secondConversationId = '65f000000000000000000022'
  conversations.set(secondConversationId, {
    _id: '65f000000000000000000022',
    customer: customerTwo.id,
    type: 'human',
    status: 'open',
    unreadAdminCount: 0,
    unreadCustomerCount: 0,
  })
  const deniedJoin = await emitWithAck(socket, 'conversation:join', {
    conversationId: '65f000000000000000000022',
  })
  assert.equal(deniedJoin.ok, false)
  const allowedJoin = await emitWithAck(socket, 'conversation:join', { conversationId })
  assert.equal(allowedJoin.ok, true)

  let teamSnapshotPromise
  const customerTwoSocket = await connectSocket(customerTwoSession.cookie, (candidate) => {
    teamSnapshotPromise = waitForSocketEvent(candidate, 'support:team-presence')
  })
  assert.equal((await teamSnapshotPromise).online, false)
  const teamOnlinePromise = waitForSocketEvent(customerTwoSocket, 'support:team-presence')
  let customerSnapshotPromise
  const adminSocket = await connectSocket(adminSession.cookie, (candidate) => {
    customerSnapshotPromise = waitForSocketEvent(candidate, 'support:customer-presence')
  })
  assert.deepEqual(await customerSnapshotPromise, {
    customerId: customerOne.id,
    online: true,
  })
  assert.equal((await teamOnlinePromise).online, true)
  const adminTabSocket = await connectSocket(adminSession.cookie)
  const secondConversationJoin = await emitWithAck(
    customerTwoSocket,
    'conversation:join',
    { conversationId: secondConversationId },
  )
  assert.equal(secondConversationJoin.ok, true)

  const foreignCallRequest = await emitWithAck(socket, 'call:request', {
    conversationId: secondConversationId,
  })
  assert.equal(foreignCallRequest.ok, false)

  const incomingCallPromise = waitForSocketEvent(adminSocket, 'call:incoming')
  const callRequest = await emitWithAck(socket, 'call:request', { conversationId })
  assert.equal(callRequest.ok, true)
  assert.equal(callRequest.status, 'ringing')
  const turnServer = callRequest.iceServers[1]
  assert.deepEqual(turnServer.urls, [
    'turn:turn.example.test:3478',
    'turns:turn.example.test:5349',
  ])
  const [expiresAt, turnCallId] = turnServer.username.split(':')
  assert.equal(turnCallId, callRequest.callId)
  assert.ok(Number(expiresAt) > Math.floor(Date.now() / 1000))
  assert.equal(
    turnServer.credential,
    createHmac('sha1', process.env.TURN_SHARED_SECRET)
      .update(turnServer.username)
      .digest('base64'),
  )
  assert.notEqual(turnServer.credential, process.env.TURN_SHARED_SECRET)
  const incomingCall = await incomingCallPromise
  assert.equal(incomingCall.callId, callRequest.callId)
  assert.equal(incomingCall.conversationId, conversationId)

  const unauthorizedAccept = await emitWithAck(adminSocket, 'call:accept', {
    callId: '00000000-0000-4000-8000-000000000000',
  })
  assert.equal(unauthorizedAccept.ok, false)
  const customerAcceptedPromise = waitForSocketEvent(socket, 'call:accepted')
  const adminAcceptedPromise = waitForSocketEvent(adminSocket, 'call:accepted')
  const acceptedCall = await emitWithAck(adminSocket, 'call:accept', {
    callId: callRequest.callId,
  })
  assert.equal(acceptedCall.ok, true)
  await Promise.all([customerAcceptedPromise, adminAcceptedPromise])

  const audioOffer = {
    callId: callRequest.callId,
    description: {
      type: 'offer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
    },
  }
  const unauthorizedAnswer = await emitWithAck(socket, 'call:answer', {
    callId: callRequest.callId,
    description: { type: 'answer', sdp: audioOffer.description.sdp },
  })
  assert.equal(unauthorizedAnswer.ok, false)
  const relayedOfferPromise = waitForSocketEvent(adminSocket, 'call:offer')
  const sentOffer = await emitWithAck(socket, 'call:offer', audioOffer)
  assert.equal(sentOffer.ok, true)
  assert.equal((await relayedOfferPromise).callId, callRequest.callId)
  const videoOffer = await emitWithAck(socket, 'call:offer', {
    ...audioOffer,
    description: {
      type: 'offer',
      sdp: `${audioOffer.description.sdp}m=video 9 UDP/TLS/RTP/SAVPF 96\r\n`,
    },
  })
  assert.equal(videoOffer.ok, false)

  const relayedAnswerPromise = waitForSocketEvent(socket, 'call:answer')
  const sentAnswer = await emitWithAck(adminSocket, 'call:answer', {
    callId: callRequest.callId,
    description: {
      type: 'answer',
      sdp: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
    },
  })
  assert.equal(sentAnswer.ok, true)
  assert.equal((await relayedAnswerPromise).callId, callRequest.callId)

  const relayedIcePromise = waitForSocketEvent(adminSocket, 'call:ice')
  const sentIce = await emitWithAck(socket, 'call:ice', {
    callId: callRequest.callId,
    candidate: {
      candidate: 'candidate:1 1 UDP 1 127.0.0.1 9 typ host',
      sdpMid: '0',
      sdpMLineIndex: 0,
    },
  })
  assert.equal(sentIce.ok, true)
  assert.equal((await relayedIcePromise).callId, callRequest.callId)
  const unauthorizedIce = await emitWithAck(customerTwoSocket, 'call:ice', {
    callId: callRequest.callId,
    candidate: null,
  })
  assert.equal(unauthorizedIce.ok, false)
  const busyCall = await emitWithAck(customerTwoSocket, 'call:request', {
    conversationId: secondConversationId,
  })
  assert.equal(busyCall.ok, false)
  assert.equal(busyCall.status, 'busy')

  const customerEndedPromise = waitForSocketEvent(socket, 'call:ended')
  const adminEndedPromise = waitForSocketEvent(adminSocket, 'call:ended')
  const endedCall = await emitWithAck(socket, 'call:end', { callId: callRequest.callId })
  assert.equal(endedCall.ok, true)
  assert.equal((await customerEndedPromise).reason, 'ended')
  assert.equal((await adminEndedPromise).reason, 'ended')

  const nextIncomingPromise = waitForSocketEvent(adminSocket, 'call:incoming')
  const nextCall = await emitWithAck(socket, 'call:request', { conversationId })
  assert.equal(nextCall.ok, true)
  await nextIncomingPromise
  const rejectedCustomerPromise = waitForSocketEvent(socket, 'call:ended')
  const rejectedAdminPromise = waitForSocketEvent(adminSocket, 'call:ended')
  const rejectedCall = await emitWithAck(adminSocket, 'call:reject', { callId: nextCall.callId })
  assert.equal(rejectedCall.ok, true)
  assert.equal((await rejectedCustomerPromise).reason, 'declined')
  assert.equal((await rejectedAdminPromise).reason, 'declined')

  const disconnectIncomingPromise = waitForSocketEvent(adminSocket, 'call:incoming')
  const disconnectCall = await emitWithAck(socket, 'call:request', { conversationId })
  assert.equal(disconnectCall.ok, true)
  await disconnectIncomingPromise
  const disconnectedCustomerPromise = waitForSocketEvent(socket, 'call:ended')
  adminSocket.disconnect()
  assert.equal((await disconnectedCustomerPromise).reason, 'disconnected')
  let customerReconnectSnapshotPromise
  const customerReconnectSocket = await connectSocket(
    customerTwoSession.cookie,
    (candidate) => {
      customerReconnectSnapshotPromise = waitForSocketEvent(candidate, 'support:team-presence')
    },
  )
  assert.equal((await customerReconnectSnapshotPromise).online, true)
  const teamOfflinePromise = waitForSocketEvent(customerTwoSocket, 'support:team-presence')
  adminTabSocket.disconnect()
  assert.equal((await teamOfflinePromise).online, false)
  const offlineCall = await emitWithAck(customerTwoSocket, 'call:request', {
    conversationId: secondConversationId,
  })
  assert.equal(offlineCall.ok, false)
  assert.equal(offlineCall.status, 'offline')
  let ownerCustomerSnapshotPromise
  const ownerSocket = await connectSocket(ownerSession.cookie, (candidate) => {
    ownerCustomerSnapshotPromise = waitForSocketEvent(
      candidate,
      'support:customer-presence',
    )
  })
  assert.deepEqual(await ownerCustomerSnapshotPromise, {
    customerId: customerOne.id,
    online: true,
  })
  const ownerInboxResponse = await fetch(
    `${baseUrl}/api/admin/support/conversations`,
    { headers: { Cookie: ownerSession.cookie } },
  )
  assert.equal(ownerInboxResponse.status, 200)
  const ownerJoin = await emitWithAck(ownerSocket, 'conversation:join', { conversationId })
  assert.equal(ownerJoin.ok, true)

  const ownerIncomingPromise = waitForSocketEvent(ownerSocket, 'call:incoming')
  const ownerCall = await emitWithAck(customerTwoSocket, 'call:request', {
    conversationId: secondConversationId,
  })
  assert.equal(ownerCall.ok, true)
  await ownerIncomingPromise
  const ownerAcceptedPromise = waitForSocketEvent(customerTwoSocket, 'call:accepted')
  const acceptedByOwner = await emitWithAck(ownerSocket, 'call:accept', {
    callId: ownerCall.callId,
  })
  assert.equal(acceptedByOwner.ok, true)
  await ownerAcceptedPromise

  const sentMessage = await emitWithAck(socket, 'message:send', {
    conversationId,
    text: '  My\u0000 private support message  ',
  })
  assert.equal(sentMessage.ok, true)
  assert.equal(messages.get(conversationId)[0].text, 'My private support message')
  const secondSentMessage = await emitWithAck(socket, 'message:send', {
    conversationId,
    text: 'A second message for pagination.',
  })
  assert.equal(secondSentMessage.ok, true)
  assert.equal(conversations.get(conversationId).unreadAdminCount, 2)

  const ownerHistoryResponse = await fetch(
    `${baseUrl}/api/admin/support/conversations/${conversationId}/messages?limit=30`,
    { headers: { Cookie: ownerSession.cookie } },
  )
  assert.equal(ownerHistoryResponse.status, 200)
  const ownerHistory = await ownerHistoryResponse.json()
  assert.deepEqual(
    ownerHistory.messages.map((message) => message.text),
    ['My private support message', 'A second message for pagination.'],
  )
  assert.equal(ownerHistory.hasMore, false)

  const customerAdminHistoryResponse = await fetch(
    `${baseUrl}/api/admin/support/conversations/${conversationId}/messages?limit=30`,
    { headers: { Cookie: customerOneSession.cookie } },
  )
  assert.equal(customerAdminHistoryResponse.status, 403)

  const missingOwnerHistoryResponse = await fetch(
    `${baseUrl}/api/admin/support/conversations/65f000000000000000000099/messages?limit=30`,
    { headers: { Cookie: ownerSession.cookie } },
  )
  assert.equal(missingOwnerHistoryResponse.status, 404)
  assert.deepEqual(await missingOwnerHistoryResponse.json(), {
    error: 'Conversation not found.',
  })

  const tooLongMessage = await emitWithAck(socket, 'message:send', {
    conversationId,
    text: 'x'.repeat(2001),
  })
  assert.equal(tooLongMessage.ok, false)
  const readEventPromise = new Promise((resolve) => socket.once('messages:read', resolve))
  const readResult = await emitWithAck(socket, 'messages:read', { conversationId })
  assert.equal(readResult.ok, true)
  assert.equal((await readEventPromise).readerRole, 'customer')
  socket.disconnect()

  const repeatedCreate = await fetch(`${baseUrl}/api/support/conversations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: customerOneSession.cookie,
      'X-CSRF-Token': customerOneSession.csrfToken,
    },
    body: JSON.stringify({}),
  })
  assert.equal(repeatedCreate.status, 200)
  assert.equal((await repeatedCreate.json()).conversation.id, conversationId)
  assert.equal(
    [...conversations.values()].filter((item) => item.customer === customerOne.id).length,
    1,
  )

  const historyResponse = await fetch(
    `${baseUrl}/api/support/conversations/${conversationId}/messages?limit=1`,
    { headers: { Cookie: customerOneSession.cookie } },
  )
  assert.equal(historyResponse.status, 200)
  const historyBody = await historyResponse.json()
  assert.equal(historyBody.messages.length, 1)
  assert.equal(historyBody.messages[0].text, 'A second message for pagination.')
  assert.equal(historyBody.hasMore, true)

  const olderHistoryResponse = await fetch(
    `${baseUrl}/api/support/conversations/${conversationId}/messages?limit=1&before=${historyBody.nextCursor}`,
    { headers: { Cookie: customerOneSession.cookie } },
  )
  assert.equal(olderHistoryResponse.status, 200)
  const olderHistoryBody = await olderHistoryResponse.json()
  assert.equal(olderHistoryBody.messages[0].text, 'My private support message')
  assert.equal(olderHistoryBody.hasMore, false)

  const privateHistoryResponse = await fetch(
    `${baseUrl}/api/support/conversations/${conversationId}/messages`,
    { headers: { Cookie: customerTwoSession.cookie } },
  )
  assert.equal(privateHistoryResponse.status, 404)
  assert.equal((await privateHistoryResponse.json()).error, 'Conversation not found.')

  const customerInboxResponse = await fetch(
    `${baseUrl}/api/admin/support/conversations`,
    { headers: { Cookie: customerTwoSession.cookie } },
  )
  assert.equal(customerInboxResponse.status, 403)

  const adminInboxResponse = await fetch(
    `${baseUrl}/api/admin/support/conversations?search=Taylor.%2A&status=open&page=1&limit=10`,
    { headers: { Cookie: adminSession.cookie } },
  )
  assert.equal(adminInboxResponse.status, 200)
  const inboxBody = await adminInboxResponse.json()
  assert.equal(inboxBody.conversations.length, 1)
  assert.equal(inboxBody.conversations[0].customer.email, customerOne.email)
  assert.equal(inboxBody.pagination.total, 1)

  const customerOneReconnect = await connectSocket(customerOneSession.cookie)
  await emitWithAck(customerOneReconnect, 'conversation:join', { conversationId })
  const ownerReplyPromise = waitForSocketEvent(customerOneReconnect, 'message:new')
  const ownerReply = await emitWithAck(ownerSocket, 'message:send', {
    conversationId,
    text: 'Owner support reply',
  })
  assert.equal(ownerReply.ok, true)
  assert.equal((await ownerReplyPromise).senderRole, 'owner')

  const customerReadEventPromise = waitForSocketEvent(customerOneReconnect, 'messages:read')
  const customerRead = await emitWithAck(customerOneReconnect, 'messages:read', {
    conversationId,
  })
  assert.equal(customerRead.ok, true)
  assert.equal(customerRead.count, 1)
  assert.equal((await customerReadEventPromise).senderRole, 'admin')
  assert.equal(conversations.get(conversationId).unreadCustomerCount, 0)
  const ownerMessage = messages.get(conversationId).find(
    (message) => message.senderRole === 'owner',
  )
  assert.equal(ownerMessage.isRead, true)
  assert.ok(ownerMessage.readAt instanceof Date)

  ownerSocket.disconnect()
  customerReconnectSocket.disconnect()
  customerOneReconnect.disconnect()
  customerTwoSocket.disconnect()
})
