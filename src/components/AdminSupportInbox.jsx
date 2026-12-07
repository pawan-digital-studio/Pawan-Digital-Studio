import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  MessageCircle,
  Search,
  Send,
} from 'lucide-react'
import { adminRequest } from '../utils/authApi.js'
import { createSupportSocket } from '../utils/supportSocket.js'
import { SupportAudioCallPanel } from './SupportAudioCall.jsx'
import { useSupportAudioCall } from '../hooks/useSupportAudioCall.js'
import './AdminSupportInbox.css'

const pageSize = 20

function mergeMessages(...groups) {
  const unique = new Map()
  for (const group of groups) {
    for (const message of group) unique.set(message.id, message)
  }
  return [...unique.values()].sort(
    (left, right) => new Date(left.createdAt) - new Date(right.createdAt),
  )
}

function formatTime(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date)
}

export function AdminSupportInbox() {
  const [conversations, setConversations] = useState([])
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 })
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('open')
  const [page, setPage] = useState(1)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [loadedRequest, setLoadedRequest] = useState('')
  const [listError, setListError] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [messages, setMessages] = useState([])
  const [messageInput, setMessageInput] = useState('')
  const [loadedHistoryKey, setLoadedHistoryKey] = useState('')
  const [hasMore, setHasMore] = useState(false)
  const [olderLoading, setOlderLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [messageError, setMessageError] = useState('')
  const [typing, setTyping] = useState(false)
  const [onlineCustomers, setOnlineCustomers] = useState({})
  const [socketConnected, setSocketConnected] = useState(false)
  const [socketStatus, setSocketStatus] = useState('connecting')
  const [socketVersion, setSocketVersion] = useState(0)
  const [supportSocket] = useState(createSupportSocket)
  const socketRef = useRef(null)
  const audioCall = useSupportAudioCall({
    socket: supportSocket,
    role: 'admin',
    conversationId: selectedId,
  })
  const selectedIdRef = useRef('')
  const cursorRef = useRef(null)
  const typingTimerRef = useRef(null)
  const typingSentRef = useRef(false)
  const messageListRef = useRef(null)
  const previousScrollHeightRef = useRef(null)
  const selectedConversation = conversations.find(
    (conversation) => String(conversation._id) === selectedId,
  )
  const selectedConversationRef = useRef(selectedConversation)

  useEffect(() => {
    selectedConversationRef.current = selectedConversation
  }, [selectedConversation])

  useEffect(() => {
    let active = true
    const requestKey = JSON.stringify([page, search, status, refreshVersion])
    const query = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    })
    if (search) query.set('search', search)
    if (status) query.set('status', status)

    adminRequest(`/support/conversations?${query.toString()}`)
      .then((result) => {
        if (!active) return
        if (!Array.isArray(result.conversations) || !result.pagination) {
          throw new Error('The support inbox returned an unexpected response.')
        }
        setConversations(result.conversations)
        setPagination(result.pagination)
        setListError('')
        setLoadedRequest(requestKey)
      })
      .catch((error) => {
        if (!active) return
        setListError(error.message)
        setLoadedRequest(requestKey)
      })

    return () => { active = false }
  }, [page, refreshVersion, search, status])

  useEffect(() => {
    const socket = supportSocket
    socketRef.current = socket

    const refreshConversations = () => setRefreshVersion((version) => version + 1)
    const handlePresence = ({ customerId, online }) => {
      setOnlineCustomers((current) => ({ ...current, [customerId]: online }))
    }
    const handleRoomPresence = (presence) => {
      if (presence.role !== 'customer') return
      const customer = selectedConversationRef.current?.customer
      if (!customer?._id) return
      setOnlineCustomers((current) => ({
        ...current,
        [String(customer._id)]: presence.online,
      }))
    }
    const handleMessage = (message) => {
      if (message.conversationId !== selectedIdRef.current) return
      setMessages((current) => mergeMessages(current, [message]))
      if (message.senderRole === 'customer') {
        socket.emit(
          'messages:read',
          { conversationId: message.conversationId },
          (result) => {
            if (result?.ok) refreshConversations()
          },
        )
      }
    }
    const handleRead = (receipt) => {
      if (receipt.conversationId !== selectedIdRef.current) return
      if (receipt.senderRole === 'admin' || receipt.senderRole === 'owner') {
        setMessages((current) => current.map((message) => (
          (message.senderRole === 'admin' || message.senderRole === 'owner') && !message.isRead
            ? { ...message, isRead: true, readAt: receipt.readAt }
            : message
        )))
      }
      refreshConversations()
    }
    const handleTyping = (event) => {
      if (event.conversationId !== selectedIdRef.current || event.role !== 'customer') return
      setTyping(event.isTyping)
      if (event.isTyping) {
        window.clearTimeout(typingTimerRef.current)
        typingTimerRef.current = window.setTimeout(() => setTyping(false), 2500)
      }
    }

    socket.on('connect', () => {
      setSocketConnected(true)
      setSocketStatus('online')
      setMessageError('')
      setSocketVersion((version) => version + 1)
    })
    socket.on('connect_error', (error) => {
      setSocketConnected(false)
      const sessionExpired = error.message === 'Authentication required.'
      setSocketStatus(!sessionExpired && socket.active ? 'reconnecting' : 'offline')
      setMessageError(sessionExpired
        ? 'Your administrator session has expired. Sign in again to continue.'
        : 'Live support is temporarily unavailable. Please reconnect.')
    })
    socket.on('disconnect', (reason) => {
      setSocketConnected(false)
      setSocketStatus(reason === 'io server disconnect' ? 'offline' : 'reconnecting')
    })
    socket.on('support:conversation-created', refreshConversations)
    socket.on('support:conversation-updated', refreshConversations)
    socket.on('support:conversation-read', refreshConversations)
    socket.on('support:customer-presence', handlePresence)
    socket.on('support:presence', handleRoomPresence)
    socket.on('message:new', handleMessage)
    socket.on('messages:read', handleRead)
    socket.on('typing:update', handleTyping)
    const handleReconnectAttempt = () => setSocketStatus('reconnecting')
    socket.io.on('reconnect_attempt', handleReconnectAttempt)
    socket.connect()

    return () => {
      window.clearTimeout(typingTimerRef.current)
      socket.io.off('reconnect_attempt', handleReconnectAttempt)
      socket.removeAllListeners()
      socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [supportSocket])

  useEffect(() => {
    const previousId = selectedIdRef.current
    selectedIdRef.current = selectedId
    cursorRef.current = null

    const socket = socketRef.current
    if (socket?.connected && previousId && previousId !== selectedId) {
      socket.emit('conversation:leave', { conversationId: previousId })
    }
    if (!selectedId) return

    let active = true
    const requestKey = `${selectedId}:${socketVersion}`
    adminRequest(`/support/conversations/${selectedId}/messages?limit=30`)
      .then((result) => {
        if (!active) return
        const pageMessages = result.messages.map((message) => ({
          ...message,
          conversationId: selectedId,
        }))
        setMessages((current) => mergeMessages(pageMessages, current))
        setHasMore(result.hasMore)
        cursorRef.current = result.nextCursor
      })
      .catch((error) => {
        if (active) setMessageError(error.message)
      })
      .finally(() => {
        if (active) setLoadedHistoryKey(requestKey)
      })

    if (socket?.connected) {
      socket.emit('conversation:join', { conversationId: selectedId }, (result) => {
        if (!result?.ok && active) {
          setMessageError(result?.error || 'Could not open this conversation.')
        } else if (result?.ok) {
          socket.emit('messages:read', { conversationId: selectedId }, (readResult) => {
            if (readResult?.ok) setRefreshVersion((version) => version + 1)
          })
        }
      })
    }

    return () => { active = false }
  }, [selectedId, socketVersion])

  useEffect(() => {
    const list = messageListRef.current
    if (!list) return
    if (previousScrollHeightRef.current !== null) {
      list.scrollTop += list.scrollHeight - previousScrollHeightRef.current
      previousScrollHeightRef.current = null
    } else {
      list.scrollTop = list.scrollHeight
    }
  }, [messages])

  useEffect(() => () => window.clearTimeout(typingTimerRef.current), [])

  function submitSearch(event) {
    event.preventDefault()
    setPage(1)
    setSearch(searchInput.trim())
    setSelectedId('')
  }

  function selectConversation(conversation) {
    setSelectedId(String(conversation._id))
    setMessageInput('')
    setTyping(false)
    setMessageError('')
  }

  async function loadOlderMessages() {
    if (!selectedId || !cursorRef.current || olderLoading) return
    setOlderLoading(true)
    setMessageError('')
    previousScrollHeightRef.current = messageListRef.current?.scrollHeight ?? 0
    try {
      const query = new URLSearchParams({
        before: cursorRef.current,
        limit: '30',
      })
      const result = await adminRequest(
        `/support/conversations/${selectedId}/messages?${query.toString()}`,
      )
      setMessages((current) => mergeMessages(
        current,
        result.messages.map((message) => ({ ...message, conversationId: selectedId })),
      ))
      setHasMore(result.hasMore)
      cursorRef.current = result.nextCursor
    } catch (error) {
      previousScrollHeightRef.current = null
      setMessageError(error.message)
    } finally {
      setOlderLoading(false)
    }
  }

  function handleTypingChange(event) {
    const value = event.target.value
    setMessageInput(value)
    const socket = socketRef.current
    if (!selectedId || !socket?.connected || selectedConversation?.status !== 'open') return

    window.clearTimeout(typingTimerRef.current)
    if (value.trim() && !typingSentRef.current) {
      typingSentRef.current = true
      socket.emit('typing:update', { conversationId: selectedId, isTyping: true })
    }
    if (!value.trim() && typingSentRef.current) {
      typingSentRef.current = false
      socket.emit('typing:update', { conversationId: selectedId, isTyping: false })
      return
    }
    if (typingSentRef.current) {
      typingTimerRef.current = window.setTimeout(() => {
        typingSentRef.current = false
        socketRef.current?.emit('typing:update', {
          conversationId: selectedId,
          isTyping: false,
        })
      }, 900)
    }
  }

  function sendMessage(event) {
    event.preventDefault()
    const text = messageInput.trim()
    const socket = socketRef.current
    if (
      !text ||
      text.length > 2000 ||
      !selectedId ||
      selectedConversation?.status !== 'open' ||
      !socket?.connected ||
      sending
    ) return

    window.clearTimeout(typingTimerRef.current)
    if (typingSentRef.current) {
      typingSentRef.current = false
      socket.emit('typing:update', { conversationId: selectedId, isTyping: false })
    }
    setSending(true)
    setMessageError('')
    socket.emit('message:send', { conversationId: selectedId, text }, (result) => {
      if (!result?.ok) setMessageError(result?.error || 'Message could not be sent.')
      else setMessageInput('')
      setSending(false)
    })
  }

  const requestKey = JSON.stringify([page, search, status, refreshVersion])
  const listLoading = loadedRequest !== requestKey
  const pages = Math.max(1, pagination.pages)
  const selectedCustomer = selectedConversation?.customer
  const customerId = selectedCustomer?._id ? String(selectedCustomer._id) : ''
  const customerOnline = Boolean(onlineCustomers[customerId])
  const currentHistoryKey = `${selectedId}:${socketVersion}`
  const historyLoading = Boolean(selectedId && loadedHistoryKey !== currentHistoryKey)
  const displayedMessages = loadedHistoryKey === currentHistoryKey ? messages : []
  const displayedHasMore = loadedHistoryKey === currentHistoryKey && hasMore

  return (
    <section className="admin-support">
      <header className="admin-support-heading">
        <div>
          <p className="admin-enquiries-kicker">Private customer messaging</p>
          <h1>Support inbox</h1>
          <p>Reply to customer messages in their secure one-to-one conversations.</p>
        </div>
        <div className="admin-support-heading-meta">
          <span className={`admin-support-connection is-${socketStatus}`} role="status">
            {socketStatus === 'online' ? 'Connected' : socketStatus === 'connecting'
              ? 'Connecting' : socketStatus === 'reconnecting' ? 'Reconnecting' : 'Offline'}
          </span>
          <span className="admin-enquiries-total">
            {pagination.total} {pagination.total === 1 ? 'conversation' : 'conversations'}
          </span>
        </div>
      </header>

      {audioCall.visible && selectedId !== audioCall.callState.conversationId && (
        <SupportAudioCallPanel call={audioCall} />
      )}

      <div className="admin-support-toolbar">
        <form className="admin-enquiries-search" onSubmit={submitSearch} role="search">
          <label htmlFor="admin-support-search">Search conversations</label>
          <div className="admin-enquiries-search-control">
            <Search size={17} aria-hidden="true" />
            <input
              autoComplete="off"
              id="admin-support-search"
              maxLength={120}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Customer name, email, or message"
              value={searchInput}
            />
            <button type="submit">Search</button>
          </div>
        </form>
        <label className="admin-enquiries-filter" htmlFor="admin-support-status">
          Conversation status
          <select
            id="admin-support-status"
            onChange={(event) => {
              setStatus(event.target.value)
              setPage(1)
              setSelectedId('')
            }}
            value={status}
          >
            <option value="open">Open</option>
            <option value="closed">Closed</option>
            <option value="">All conversations</option>
          </select>
        </label>
      </div>

      {listError && <p className="admin-enquiries-error" role="alert">{listError}</p>}

      <div className={`admin-support-layout${selectedId ? ' has-selection' : ''}`}>
        <section className="admin-support-list" aria-label="Support conversations">
          {listLoading ? (
            <p className="admin-enquiries-loading" role="status">
              <LoaderCircle className="admin-enquiries-spinner" size={18} />
              Loading conversations…
            </p>
          ) : conversations.length ? conversations.map((conversation) => {
            const customer = conversation.customer
            const conversationId = String(conversation._id)
            const isSelected = conversationId === selectedId
            return (
              <button
                aria-current={isSelected ? 'true' : undefined}
                className={`admin-support-row${isSelected ? ' is-selected' : ''}`}
                key={conversationId}
                onClick={() => selectConversation(conversation)}
                type="button"
              >
                <span className={`admin-support-presence${onlineCustomers[String(customer?._id)] ? ' is-online' : ''}`} aria-hidden="true" />
                <span className="admin-support-row-copy">
                  <strong>{customer?.name || 'Customer'}</strong>
                  <small>{customer?.email || 'Customer account'}</small>
                  <span>{conversation.lastMessage?.text || 'No messages yet'}</span>
                </span>
                <span className="admin-support-row-meta">
                  <time>{formatTime(conversation.lastMessageAt || conversation.updatedAt)}</time>
                  {conversation.unreadAdminCount > 0 && (
                    <span className="admin-support-unread" aria-label={`${conversation.unreadAdminCount} unread`}>
                      {conversation.unreadAdminCount > 99 ? '99+' : conversation.unreadAdminCount}
                    </span>
                  )}
                  {conversation.enquiry?.projectType && (
                    <small>{conversation.enquiry.projectType}</small>
                  )}
                </span>
              </button>
            )
          }) : (
            <div className="admin-support-empty">
              <MessageCircle size={23} />
              <p>No conversations found.</p>
            </div>
          )}
          <footer className="admin-enquiries-pagination">
            <span>
              Showing {pagination.total ? (page - 1) * pageSize + 1 : 0}
              –{Math.min(page * pageSize, pagination.total)} of {pagination.total}
            </span>
            <div>
              <button
                aria-label="Previous support page"
                disabled={page <= 1 || listLoading}
                onClick={() => {
                  setPage((current) => Math.max(1, current - 1))
                  setSelectedId('')
                }}
                type="button"
              >
                <ChevronLeft size={16} /> Previous
              </button>
              <span>Page {page} of {pages}</span>
              <button
                aria-label="Next support page"
                disabled={page >= pages || listLoading}
                onClick={() => {
                  setPage((current) => current + 1)
                  setSelectedId('')
                }}
                type="button"
              >
                Next <ChevronRight size={16} />
              </button>
            </div>
          </footer>
        </section>

        {selectedConversation ? (
          <section className="admin-support-thread" aria-label="Selected conversation">
            <header className="admin-support-thread-header">
              <div>
                <span className={`admin-support-presence${customerOnline ? ' is-online' : ''}`} aria-hidden="true" />
                <div>
                  <h2>{selectedCustomer?.name || 'Customer'}</h2>
                  <p>{selectedCustomer?.email || 'Customer account'} · {customerOnline ? 'Online' : 'Offline'}</p>
                  {selectedConversation.enquiry?.projectType && (
                    <small>Enquiry: {selectedConversation.enquiry.projectType}</small>
                  )}
                </div>
              </div>
              <span className={`admin-support-status ${selectedConversation.status}`}>
                {selectedConversation.status}
              </span>
              <SupportAudioCallPanel call={audioCall} />
            </header>
            <div className="admin-support-messages" ref={messageListRef} role="log" aria-live="polite">
              {displayedHasMore && (
                <button
                  className="admin-support-load-older"
                  disabled={olderLoading}
                  onClick={loadOlderMessages}
                  type="button"
                >
                  {olderLoading ? 'Loading…' : 'Load earlier messages'}
                </button>
              )}
              {historyLoading ? (
                <p className="admin-enquiries-loading" role="status">Loading conversation…</p>
              ) : displayedMessages.length ? displayedMessages.map((message) => {
                const ownMessage = message.senderRole === 'admin' || message.senderRole === 'owner'
                return (
                  <article
                    className={`admin-support-message${ownMessage ? ' is-own' : ''}`}
                    key={message.id}
                  >
                    {!ownMessage && <span>Customer</span>}
                    <p>{message.text}</p>
                    <div>
                      <time dateTime={message.createdAt}>{formatTime(message.createdAt)}</time>
                      {ownMessage && (
                        <span aria-label={message.isRead ? 'Read' : 'Sent'}>
                          <Check size={12} />{message.isRead ? 'Read' : 'Sent'}
                        </span>
                      )}
                    </div>
                  </article>
                )
              }) : (
                <p className="admin-support-thread-empty">This conversation has no messages yet.</p>
              )}
              {typing && <p className="admin-support-typing" role="status">Customer is typing…</p>}
            </div>
            {messageError && <p className="admin-enquiries-error" role="alert">{messageError}</p>}
            {selectedConversation.status === 'open' ? (
              <form className="admin-support-composer" onSubmit={sendMessage}>
                <label className="visually-hidden" htmlFor="admin-support-message">Reply to customer</label>
                <textarea
                  id="admin-support-message"
                  maxLength={2000}
                  onChange={handleTypingChange}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      sendMessage(event)
                    }
                  }}
                  placeholder="Write a private reply…"
                  rows={1}
                  value={messageInput}
                />
                <button
                  aria-label="Send reply"
                  disabled={!messageInput.trim() || sending || !socketConnected}
                  type="submit"
                >
                  <Send size={16} />
                </button>
              </form>
            ) : (
              <p className="admin-support-closed-note">This conversation is closed and cannot receive replies.</p>
            )}
          </section>
        ) : (
          <div className="admin-support-no-selection">
            <MessageCircle size={28} />
            <h2>Select a conversation</h2>
            <p>Customer messages and replies will appear here.</p>
          </div>
        )}
      </div>
    </section>
  )
}
