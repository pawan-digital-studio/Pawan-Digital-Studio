import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Headphones, LoaderCircle, MessageCircle, Send, X } from 'lucide-react'
import { useSession } from '../context/useSession.js'
import { supportRequest } from '../utils/authApi.js'
import { createSupportSocket } from '../utils/supportSocket.js'
import { SupportAudioCallPanel } from './SupportAudioCall.jsx'
import { useSupportAudioCall } from '../hooks/useSupportAudioCall.js'
import './SupportChat.css'

const pageSize = 30

function mergeMessages(...groups) {
  const unique = new Map()
  for (const group of groups) {
    for (const message of group) unique.set(message.id, message)
  }
  return [...unique.values()].sort(
    (left, right) => new Date(left.createdAt) - new Date(right.createdAt),
  )
}

function formatMessageTime(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function SupportChat({ initiallyOpen = false }) {
  const { loading: sessionLoading, user } = useSession()
  return (
    <SupportChatPanel
      key={`${user?.id || 'guest'}:${user?.role || ''}`}
      initiallyOpen={initiallyOpen}
      sessionLoading={sessionLoading}
      user={user}
    />
  )
}

function SupportChatPanel({ initiallyOpen, sessionLoading, user }) {
  const userRole = user?.role
  const [isOpen, setIsOpen] = useState(initiallyOpen)
  const [conversation, setConversation] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [unreadCount, setUnreadCount] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [olderLoading, setOlderLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(initiallyOpen)
  const [error, setError] = useState('')
  const [typing, setTyping] = useState(false)
  const [teamStatus, setTeamStatus] = useState('connecting')
  const [socketConnected, setSocketConnected] = useState(false)
  const [supportSocket, setSupportSocket] = useState(null)
  const socketRef = useRef(null)
  const conversationCreationRef = useRef(null)
  const conversationRef = useRef(conversation)
  const audioCall = useSupportAudioCall({
    socket: supportSocket,
    role: 'customer',
    conversationId: conversation?.id,
  })
  const messageListRef = useRef(null)
  const typingTimerRef = useRef(null)
  const typingSentRef = useRef(false)
  const cursorRef = useRef(null)
  const preserveScrollRef = useRef(null)
  const isOpenRef = useRef(isOpen)
  const callInProgress = ['requesting', 'ringing', 'incoming', 'connecting', 'active']
    .includes(audioCall.callState.status)

  useEffect(() => {
    isOpenRef.current = isOpen
  }, [isOpen])

  useEffect(() => {
    conversationRef.current = conversation
  }, [conversation])

  const ensureConversation = useCallback(async (isActive = () => true) => {
    if (conversationRef.current) return conversationRef.current
    if (!conversationCreationRef.current) {
      conversationCreationRef.current = supportRequest('/conversations', {
        method: 'POST',
        body: {},
      })
    }
    const request = conversationCreationRef.current

    try {
      const result = await request
      if (isActive()) {
        conversationRef.current = result.conversation
        setConversation(result.conversation)
        setUnreadCount(result.conversation.unreadCount || 0)
      }
      return result.conversation
    } finally {
      if (conversationCreationRef.current === request) {
        conversationCreationRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    if (sessionLoading || userRole !== 'customer') return undefined

    let active = true
    async function loadConversation() {
      try {
        const result = await supportRequest('/conversations/current')
        if (!active) return
        if (result.conversation) {
          conversationRef.current = result.conversation
          setConversation(result.conversation)
          setUnreadCount(result.conversation.unreadCount || 0)
        } else if (initiallyOpen) {
          await ensureConversation(() => active)
        }
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active && initiallyOpen) setBusy(false)
      }
    }

    void loadConversation()

    return () => { active = false }
  }, [ensureConversation, initiallyOpen, sessionLoading, user?.id, userRole])

  useEffect(() => {
    if (sessionLoading || !user?.id || userRole !== 'customer') {
      return undefined
    }

    let active = true
    const socket = createSupportSocket()
    socketRef.current = socket

    const handleNewMessage = (message) => {
      if (message.conversationId !== conversation.id) return
      setMessages((current) => mergeMessages(current, [message]))
      if (message.senderRole !== 'customer' && !isOpenRef.current) {
        setUnreadCount((count) => count + 1)
      } else if (message.senderRole !== 'customer' && isOpenRef.current) {
        socket.emit('messages:read', { conversationId: conversation.id }, (result) => {
          if (result?.ok) setUnreadCount(0)
        })
      }
    }
    const handleRead = (receipt) => {
      if (receipt.conversationId !== conversation.id) return
      if (receipt.readerRole === 'customer') setUnreadCount(0)
      if (receipt.senderRole === 'customer') {
        setMessages((current) => current.map((message) => (
          message.senderRole === 'customer' && !message.isRead
            ? { ...message, isRead: true, readAt: receipt.readAt }
            : message
        )))
      }
    }
    const handlePresence = (presence) => {
      if (presence.role === 'admin') {
        setTeamStatus(presence.online ? 'online' : 'offline')
      }
    }
    const handleTeamPresence = ({ online }) => {
      setTeamStatus(online ? 'online' : 'offline')
    }
    const handleTyping = (event) => {
      if (
        event.conversationId !== conversation.id ||
        (event.role !== 'admin' && event.role !== 'owner')
      ) return
      setTyping(event.isTyping)
      if (event.isTyping) {
        window.clearTimeout(typingTimerRef.current)
        typingTimerRef.current = window.setTimeout(() => setTyping(false), 2500)
      }
    }

    async function loadLatestMessages() {
      setHistoryLoading(true)
      try {
        const result = await supportRequest(
          `/conversations/${conversation.id}/messages?limit=${pageSize}`,
        )
        if (!active) return
        setMessages((current) => mergeMessages(result.messages, current))
        setHasMore(result.hasMore)
        cursorRef.current = result.nextCursor
      } catch (requestError) {
        if (active) setError(requestError.message)
      } finally {
        if (active) setHistoryLoading(false)
      }
    }

    socket.on('connect', () => {
      setSupportSocket(socket)
      setSocketConnected(true)
      if (!conversation?.id) return
      socket.emit('conversation:join', { conversationId: conversation.id }, (result) => {
        if (!result?.ok || !active) {
          if (active) setError(result?.error || 'Could not join live support.')
          return
        }
        setTeamStatus(result.teamOnline ? 'online' : 'offline')
        setError('')
        loadLatestMessages().then(() => {
          if (isOpenRef.current) {
            socket.emit('messages:read', { conversationId: conversation.id }, (readResult) => {
              if (readResult?.ok) setUnreadCount(0)
            })
          }
        })
      })
    })
    socket.on('connect_error', (connectionError) => {
      setSocketConnected(false)
      const sessionExpired = connectionError.message === 'Authentication required.'
      setTeamStatus(!sessionExpired && socket.active ? 'reconnecting' : 'offline')
      if (active) {
        setError(sessionExpired
          ? 'Your session has expired. Sign in again to continue live support.'
          : 'Live support is temporarily unavailable. Please try again.')
      }
    })
    socket.on('disconnect', (reason) => {
      setSocketConnected(false)
      setTeamStatus(reason === 'io server disconnect' ? 'offline' : 'reconnecting')
    })
    socket.on('message:new', handleNewMessage)
    socket.on('messages:read', handleRead)
    socket.on('support:presence', handlePresence)
    socket.on('support:team-presence', handleTeamPresence)
    socket.on('typing:update', handleTyping)
    socket.connect()

    return () => {
      active = false
      window.clearTimeout(typingTimerRef.current)
      typingSentRef.current = false
      socket.removeAllListeners()
      socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [conversation?.id, sessionLoading, user?.id, userRole])

  useEffect(() => {
    if (!isOpen || !conversation?.id || !socketRef.current?.connected) return
    socketRef.current.emit('messages:read', { conversationId: conversation.id }, (result) => {
      if (result?.ok) setUnreadCount(0)
    })
  }, [conversation?.id, isOpen])

  useEffect(() => {
    const list = messageListRef.current
    if (!list) return
    if (preserveScrollRef.current !== null) {
      list.scrollTop += list.scrollHeight - preserveScrollRef.current
      preserveScrollRef.current = null
    } else {
      list.scrollTop = list.scrollHeight
    }
  }, [messages])

  useEffect(() => () => window.clearTimeout(typingTimerRef.current), [])

  async function handleOpen() {
    if (isOpen && callInProgress) return
    setIsOpen((open) => !open)
    if (isOpen || sessionLoading || !user || user.role !== 'customer' || conversation) return

    setError('')
    setBusy(true)
    try {
      await ensureConversation()
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function loadOlderMessages() {
    if (!conversation?.id || !cursorRef.current || olderLoading) return
    setOlderLoading(true)
    setError('')
    preserveScrollRef.current = messageListRef.current?.scrollHeight ?? 0
    try {
      const query = new URLSearchParams({
        before: cursorRef.current,
        limit: String(pageSize),
      })
      const result = await supportRequest(
        `/conversations/${conversation.id}/messages?${query.toString()}`,
      )
      setMessages((current) => mergeMessages(result.messages, current))
      setHasMore(result.hasMore)
      cursorRef.current = result.nextCursor
    } catch (requestError) {
      preserveScrollRef.current = null
      setError(requestError.message)
    } finally {
      setOlderLoading(false)
    }
  }

  function handleInputChange(event) {
    const value = event.target.value
    setInput(value)
    if (!conversation?.id || !socketRef.current?.connected) return
    window.clearTimeout(typingTimerRef.current)
    if (value.trim() && !typingSentRef.current) {
      typingSentRef.current = true
      socketRef.current.emit('typing:update', {
        conversationId: conversation.id,
        isTyping: true,
      })
    }
    if (!value.trim() && typingSentRef.current) {
      typingSentRef.current = false
      socketRef.current.emit('typing:update', {
        conversationId: conversation.id,
        isTyping: false,
      })
      return
    }
    if (typingSentRef.current) {
      typingTimerRef.current = window.setTimeout(() => {
        typingSentRef.current = false
        socketRef.current?.emit('typing:update', {
          conversationId: conversation.id,
          isTyping: false,
        })
      }, 900)
    }
  }

  function handleSend(event) {
    event.preventDefault()
    const text = input.trim()
    const socket = socketRef.current
    if (!text || text.length > 2000 || !conversation?.id || !socket?.connected || sending) {
      return
    }

    setSending(true)
    setError('')
    window.clearTimeout(typingTimerRef.current)
    if (typingSentRef.current) {
      typingSentRef.current = false
      socket.emit('typing:update', {
        conversationId: conversation.id,
        isTyping: false,
      })
    }
    socket.emit('message:send', { conversationId: conversation.id, text }, (result) => {
      if (!result?.ok) setError(result?.error || 'Message could not be sent.')
      else setInput('')
      setSending(false)
    })
  }

  if (user?.role === 'admin' || user?.role === 'owner') return null

  const teamStatusLabel = {
    connecting: 'Connecting to the studio team…',
    online: 'Studio team online',
    offline: 'Studio team offline',
    reconnecting: 'Reconnecting to the studio team…',
  }[teamStatus]

  return (
    <div className={`support-chat${isOpen ? ' support-chat-open' : ''}`}>
      {isOpen && (
        <section
          aria-labelledby="support-chat-title"
          aria-modal="false"
          className="support-chat-panel"
          id="support-chat-panel"
          role="dialog"
        >
          <header className="support-chat-header">
            <span className="support-chat-avatar"><Headphones size={18} /></span>
            <div className="support-chat-heading">
              <h2 id="support-chat-title">Live support</h2>
              <p className={`team-status is-${teamStatus}`} aria-live="polite">
                {user?.role === 'customer'
                  ? teamStatusLabel
                  : 'Private customer support'}
              </p>
            </div>
            <div className="support-chat-header-actions">
              {user?.role === 'customer' && conversation?.status === 'open' && (
                <SupportAudioCallPanel
                  call={audioCall}
                  canStart
                  disabled={!socketConnected}
                />
              )}
              <button
                aria-label="Close live support"
                className="support-chat-close"
                disabled={callInProgress}
                onClick={() => setIsOpen(false)}
                type="button"
              >
                <X size={18} />
              </button>
            </div>
          </header>

          {sessionLoading ? (
            <div className="support-chat-loading" role="status">
              <LoaderCircle size={18} className="support-chat-spinner" />
              Checking your account…
            </div>
          ) : !user ? (
            <div className="support-chat-guest">
              <Headphones size={28} />
              <h3>Chat privately with our team</h3>
              <p>Sign in or create a customer account to start a private support conversation.</p>
              <a className="support-chat-action" href="/account">Log in</a>
              <a className="support-chat-secondary" href="/signup">Create an account</a>
            </div>
          ) : busy || historyLoading && !messages.length ? (
            <div className="support-chat-loading" role="status">
              <LoaderCircle size={18} className="support-chat-spinner" />
              Connecting to support…
            </div>
          ) : (
            <>
              <div className="support-chat-messages" ref={messageListRef} role="log" aria-live="polite">
                {hasMore && (
                  <button
                    className="support-chat-load-older"
                    disabled={olderLoading}
                    onClick={loadOlderMessages}
                    type="button"
                  >
                    {olderLoading ? 'Loading…' : 'Load earlier messages'}
                  </button>
                )}
                {!messages.length && (
                  <p className="support-chat-empty">
                    Send a message to start a private conversation with the studio team.
                  </p>
                )}
                {messages.map((message) => {
                  const ownMessage = message.senderRole === 'customer'
                  return (
                    <article
                      className={`support-chat-message${ownMessage ? ' is-own' : ''}`}
                      key={message.id}
                    >
                      {!ownMessage && <span className="support-chat-sender">Studio team</span>}
                      <p>{message.text}</p>
                      <div className="support-chat-message-meta">
                        <time dateTime={message.createdAt}>{formatMessageTime(message.createdAt)}</time>
                        {ownMessage && (
                          <span aria-label={message.isRead ? 'Read' : 'Sent'}>
                            <Check size={12} />{message.isRead ? 'Read' : 'Sent'}
                          </span>
                        )}
                      </div>
                    </article>
                  )
                })}
                {typing && <p className="support-chat-typing" role="status">Studio team is typing…</p>}
              </div>
              {error && <p className="support-chat-error" role="alert">{error}</p>}
              <form className="support-chat-composer" onSubmit={handleSend}>
                <label className="visually-hidden" htmlFor="support-chat-input">Your message</label>
                <textarea
                  id="support-chat-input"
                  maxLength={2000}
                  onChange={handleInputChange}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault()
                      handleSend(event)
                    }
                  }}
                  placeholder="Write a message…"
                  rows={1}
                  value={input}
                />
                <button
                  aria-label="Send message"
                  disabled={!input.trim() || sending || !socketConnected}
                  type="submit"
                >
                  <Send size={16} />
                </button>
              </form>
              <p className="support-chat-privacy">Private conversation with the Pawan Digital Studio team.</p>
            </>
          )}
        </section>
      )}
      <button
        aria-controls={isOpen ? 'support-chat-panel' : undefined}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close live support chat' : 'Open live support chat'}
        className="support-chat-toggle"
        disabled={sessionLoading || (isOpen && callInProgress)}
        onClick={handleOpen}
        type="button"
      >
        {isOpen ? <X size={20} /> : <MessageCircle size={20} />}
        <span>{isOpen ? 'Close support' : 'Live Support'}</span>
        {!isOpen && unreadCount > 0 && (
          <span className="support-chat-unread" aria-label={`${unreadCount} unread messages`}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
    </div>
  )
}
