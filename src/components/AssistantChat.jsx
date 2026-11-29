import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Bot, MessageCircle, Send, X } from 'lucide-react'
import { getSocialLink } from '../data/socialLinks.js'

const quickQuestions = [
  'What services do you offer?',
  'How does the process work?',
  'How can I get started?',
]

const whatsappUrl = getSocialLink('whatsapp')?.url

function getLocalReply(message) {
  const question = message.toLowerCase()

  if (/(price|pricing|cost|budget|charge)/.test(question)) {
    return 'Project costs depend on the scope, content, and features. Share your estimated budget and a few project details in the contact form, and Pawan can suggest a sensible next step.'
  }

  if (/(process|steps|timeline|how long|launch)/.test(question)) {
    return 'The process starts with a conversation about your business and goals, then moves through content and direction, design and development, and a final review before launch. The timing depends on the project scope.'
  }

  if (/(service|website|e-commerce|ecommerce|portfolio|redesign|maintenance)/.test(question)) {
    return 'Pawan Digital Studio works on business websites, e-commerce and product catalogues, portfolio sites, redesigns, and website maintenance. You can explore the services on this page or share what you need in the contact form.'
  }

  if (/(contact|talk|person|whatsapp|reach|start|enquir)/.test(question)) {
    return 'You can reach Pawan through WhatsApp for a quick conversation, or use the project enquiry form to share your business type, budget, and project description.'
  }

  return 'I can help with services, the project process, and getting in touch. For advice about your specific project, send a short brief to Pawan using the contact form or WhatsApp.'
}

export function AssistantChat() {
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content:
        'Hi, I’m Pawan AI Assistant. I can help with common questions about services and the project process, or point you towards Pawan.',
    },
  ])
  const toggleRef = useRef(null)
  const inputRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const wasOpen = useRef(false)
  const reduceMotion = useReducedMotion()
  const endpoint = import.meta.env.VITE_AI_ASSISTANT_ENDPOINT

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus()
      wasOpen.current = true
    } else if (wasOpen.current) {
      toggleRef.current?.focus()
      wasOpen.current = false
    }
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      const container = messagesContainerRef.current
      if (container) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: reduceMotion ? 'auto' : 'smooth',
        })
      }
    }
  }, [isOpen, messages, reduceMotion])

  async function sendMessage(message) {
    const text = message.trim()
    if (!text || isLoading) {
      return
    }

    const userMessage = { role: 'user', content: text }
    const conversation = [...messages, userMessage]
    setMessages(conversation)
    setInput('')
    setError('')

    if (!endpoint) {
      setMessages([...conversation, { role: 'assistant', content: getLocalReply(text) }])
      return
    }

    setIsLoading(true)
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: conversation.map(({ role, content }) => ({ role, content })),
        }),
      })

      if (!response.ok) {
        throw new Error(`Assistant request failed with status ${response.status}.`)
      }

      const payload = await response.json()
      if (typeof payload.reply !== 'string' || !payload.reply.trim()) {
        throw new Error('Assistant response did not include a reply.')
      }

      setMessages((current) => [
        ...current,
        { role: 'assistant', content: payload.reply.trim() },
      ])
    } catch {
      setError('The assistant service could not be reached. You can still contact Pawan using the enquiry form.')
    } finally {
      setIsLoading(false)
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    sendMessage(input)
  }

  return (
    <div className="assistant">
      <AnimatePresence>
        {isOpen && (
          <motion.aside
            className="assistant-panel"
            id="pawan-assistant-panel"
            role="dialog"
            aria-modal="false"
            aria-labelledby="assistant-title"
            initial={reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setIsOpen(false)
              }
            }}
          >
            <header className="assistant-header">
              <span className="assistant-avatar"><Bot size={19} /></span>
              <div>
                <h2 id="assistant-title">Pawan AI Assistant</h2>
                <p>Quick guidance · no enquiry is sent</p>
              </div>
              <button
                className="assistant-close"
                type="button"
                aria-label="Close chat"
                onClick={() => setIsOpen(false)}
              >
                <X size={18} />
              </button>
            </header>

            <div
              className="assistant-messages"
              ref={messagesContainerRef}
              role="log"
              aria-live="polite"
            >
              {messages.map((message, index) => (
                <p
                  className={`assistant-message assistant-message-${message.role}`}
                  key={`${message.role}-${index}`}
                >
                  {message.content}
                </p>
              ))}
              {isLoading && <p className="assistant-typing">Pawan AI Assistant is replying…</p>}
            </div>

            {error && <p className="assistant-error" role="alert">{error}</p>}

            {messages.length === 1 && (
              <div className="assistant-quick-questions" aria-label="Suggested questions">
                {quickQuestions.map((question) => (
                  <button
                    key={question}
                    type="button"
                    disabled={isLoading}
                    onClick={() => sendMessage(question)}
                  >
                    {question}
                  </button>
                ))}
              </div>
            )}

            <form className="assistant-input-row" onSubmit={handleSubmit}>
              <label className="visually-hidden" htmlFor="assistant-message">
                Your message
              </label>
              <input
                ref={inputRef}
                id="assistant-message"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Ask a question…"
                maxLength={500}
              />
              <button type="submit" aria-label="Send message" disabled={!input.trim() || isLoading}>
                <Send size={16} />
              </button>
            </form>

            <div className="assistant-contact">
              {whatsappUrl && (
                <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  <MessageCircle size={14} /> WhatsApp Pawan <ArrowUpRight size={13} />
                </a>
              )}
              <a href="#contact" onClick={() => setIsOpen(false)}>
                Contact form <ArrowUpRight size={13} />
              </a>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <button
        ref={toggleRef}
        className="assistant-toggle"
        type="button"
        aria-label={isOpen ? 'Close Pawan AI Assistant' : 'Open Pawan AI Assistant'}
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'pawan-assistant-panel' : undefined}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? <X size={21} /> : <MessageCircle size={21} />}
        <span>{isOpen ? 'Close' : 'Ask Pawan AI'}</span>
      </button>
    </div>
  )
}
