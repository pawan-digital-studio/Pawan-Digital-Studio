import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowUpRight,
  Bot,
  Check,
  Copy,
  MessageCircle,
  RotateCcw,
  Send,
  X,
} from 'lucide-react'
import { services } from '../data/services.js'

const endpoint = import.meta.env.VITE_AI_ASSISTANT_ENDPOINT || '/api/assistant'
const initialMessage = {
  role: 'assistant',
  source: 'info',
  content:
    'Hi, I’m the Pawan Digital Studio consultant. Ask about website options, features, the process, or what might suit your business.',
  suggestions: [
    'What kind of website might suit my business?',
    'What features should I consider?',
    'How does the website process work?',
  ],
  timestamp: Date.now(),
}

function detectLanguage(text) {
  if (/[\u0900-\u097f]/.test(text)) {
    return 'hindi'
  }

  if (/\b(mujhe|chahiye|karna|kaise|kitna|hai|hoga|banwani|banwana|batao|mere|aap|kya|ka|ke|ki|website banwani)\b/i.test(text)) {
    return 'hinglish'
  }

  return 'english'
}

function suggestionsFor(message, language) {
  const text = message.toLowerCase()
  const serviceSuggestions = {
    english: [
      'What features do you need most?',
      'What kind of business is this for?',
      'What budget range are you considering?',
    ],
    hindi: [
      'आपको कौन-से फ़ीचर्स चाहिए?',
      'यह किस तरह के व्यवसाय के लिए है?',
      'आपका अनुमानित बजट क्या है?',
    ],
    hinglish: [
      'Aapko kaun-se features chahiye?',
      'Yeh kis type ke business ke liye hai?',
      'Aapka approximate budget kya hai?',
    ],
  }
  const pricingSuggestions = {
    english: ['What affects the project scope?', 'How do I share a project brief?'],
    hindi: ['प्रोजेक्ट का दायरा किन बातों पर निर्भर करता है?', 'मैं प्रोजेक्ट की जानकारी कैसे भेजूँ?'],
    hinglish: ['Project ka scope kin baaton par depend karta hai?', 'Main project details kaise bhejun?'],
  }
  const selectedLanguage = language === 'auto' ? detectLanguage(message) : language
  const copy = text.match(/price|pricing|cost|budget|कीमत|बजट|kharcha|kitna/)
    ? pricingSuggestions
    : serviceSuggestions

  return copy[selectedLanguage] ?? copy.english
}

function getLocalReply(message, history, language) {
  const detectedLanguage = language === 'auto' ? detectLanguage(message) : language
  const text = message.toLowerCase()
  const isPricing = /price|pricing|cost|budget|कीमत|बजट|kharcha|kitna/.test(text)
  const isProcess = /process|steps|timeline|how long|launch|प्रक्रिया|कब तक|kaise/.test(text)
  const isContact = /contact|talk|person|whatsapp|reach|start|enquir|संपर्क|बात/.test(text)
  const isWebsiteRequest = /website|site|store|e-?commerce|portfolio|redesign|वेबसाइट|बनwani|banwani|chahiye/.test(text)
  const previousAssistant = [...history].reverse().find(
    (item) => item.role === 'assistant' && item.source === 'local',
  )

  if (detectedLanguage === 'hindi') {
    if (isPricing) {
      return 'इस वेबसाइट पर कोई तय कीमत प्रकाशित नहीं है। लागत वेबसाइट के दायरे, सामग्री और फ़ीचर्स पर निर्भर करती है। संपर्क फ़ॉर्म में अनुमानित बजट साझा करें, ताकि Pawan उपयुक्त दायरे पर बात कर सकें।'
    }
    if (isProcess) {
      return 'मौजूदा प्रक्रिया में पहले व्यवसाय और लक्ष्यों पर बातचीत, फिर सामग्री और दिशा, डिज़ाइन व डेवलपमेंट, और लॉन्च से पहले समीक्षा शामिल है। समय प्रोजेक्ट के दायरे पर निर्भर करेगा।'
    }
    if (isContact) {
      return 'Pawan Digital Studio से संपर्क करने के लिए Contact section में दिए गए विकल्पों या enquiry form का उपयोग करें। केवल प्रोजेक्ट के लिए ज़रूरी जानकारी साझा करें।'
    }
    if (isWebsiteRequest && !previousAssistant) {
      return 'ज़रूर—यह वेबसाइट किस तरह के व्यवसाय या संगठन के लिए चाहिए?'
    }
    return `Pawan Digital Studio की सूची में ${services.map((service) => service.title).join(', ')} शामिल हैं। आप किस तरह की वेबसाइट पर विचार कर रहे हैं?`
  }

  if (detectedLanguage === 'hinglish') {
    if (isPricing) {
      return 'Is website par fixed pricing publish nahi hai. Cost website ke scope, content aur features par depend karti hai. Contact form mein approximate budget share karein, taaki Pawan suitable scope discuss kar saken.'
    }
    if (isProcess) {
      return 'Current process business aur goals ki conversation se shuru hota hai, phir content aur direction, design aur development, aur launch se pehle review hota hai. Timing project scope par depend karti hai.'
    }
    if (isContact) {
      return 'Pawan Digital Studio se baat karne ke liye Contact section ke options ya enquiry form use karein. Sirf project ke liye zaroori details share karein.'
    }
    if (isWebsiteRequest && !previousAssistant) {
      return 'Bilkul—yeh website kis type ke business ya organization ke liye hai?'
    }
    return `Pawan Digital Studio ki listed services mein ${services.map((service) => service.title).join(', ')} shamil hain. Aap kis type ki website soch rahe hain?`
  }

  if (isPricing) {
    return 'There is no fixed price published on this website. Cost depends on the website scope, content, and features. Share an approximate budget through the contact form so Pawan can discuss a suitable scope.'
  }
  if (isProcess) {
    return 'The process starts with a conversation about your business and goals, then moves through content and direction, design and development, and a review before launch. Timing depends on project scope.'
  }
  if (isContact) {
    return 'Use the contact options in the Contact section or send a project enquiry. Share only details needed to discuss your project.'
  }
  if (isWebsiteRequest && !previousAssistant) {
    return 'What kind of business or organization would the website be for?'
  }

  return `The listed services are ${services.map((service) => service.title).join(', ')}. What kind of website are you considering?`
}

function formatTime(timestamp, language) {
  const locale = language === 'hindi' ? 'hi-IN' : language === 'hinglish' ? 'en-IN' : 'en'
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(timestamp)
}

export function AssistantChat() {
  const [isOpen, setIsOpen] = useState(false)
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isAssistantUnavailable, setIsAssistantUnavailable] = useState(false)
  const [error, setError] = useState('')
  const [language, setLanguage] = useState('auto')
  const [copiedMessage, setCopiedMessage] = useState(null)
  const [messages, setMessages] = useState([initialMessage])
  const toggleRef = useRef(null)
  const inputRef = useRef(null)
  const messagesContainerRef = useRef(null)
  const wasOpen = useRef(false)
  const reduceMotion = useReducedMotion()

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
    if (isOpen && messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: reduceMotion ? 'auto' : 'smooth',
      })
    }
  }, [isOpen, messages, reduceMotion])

  async function sendMessage(message) {
    const text = message.trim()
    if (!text || text.length > 1000 || isLoading) {
      return
    }

    const userMessage = { role: 'user', content: text, timestamp: Date.now() }
    const conversation = [...messages, userMessage]
    setMessages(conversation)
    setInput('')
    setError('')
    if (isAssistantUnavailable) {
      setError('AI is unavailable. A clearly labeled local response is shown instead.')
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          source: 'local',
          content: getLocalReply(text, current, language),
          suggestions: suggestionsFor(text, language),
          timestamp: Date.now(),
        },
      ])
      return
    }

    setIsLoading(true)

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(25000),
        body: JSON.stringify({
          message: text,
          history: conversation
            .slice(-12)
            .map(({ role, content }) => ({ role, content })),
          language,
        }),
      })

      if (!response.ok) {
        if (response.status === 404 || response.status >= 500) {
          setIsAssistantUnavailable(true)
        }
        throw new Error(`Assistant request failed with status ${response.status}.`)
      }

      const payload = await response.json()
      if (typeof payload.reply !== 'string' || !payload.reply.trim()) {
        throw new Error('Assistant response did not include a reply.')
      }

      const suggestions = Array.isArray(payload.suggestions)
        ? payload.suggestions.filter((item) => typeof item === 'string').slice(0, 3)
        : []
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          source: 'ai',
          content: payload.reply.trim(),
          suggestions: suggestions.length ? suggestions : suggestionsFor(text, language),
          timestamp: Date.now(),
        },
      ])
    } catch (requestError) {
      if (
        requestError instanceof TypeError ||
        requestError.name === 'AbortError' ||
        requestError.name === 'TimeoutError'
      ) {
        setIsAssistantUnavailable(true)
      }
      setError('AI is unavailable right now. A clearly labeled local response is shown instead.')
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          source: 'local',
          content: getLocalReply(text, current, language),
          suggestions: suggestionsFor(text, language),
          timestamp: Date.now(),
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  function clearConversation() {
    setMessages([{ ...initialMessage, timestamp: Date.now() }])
    setError('')
    setCopiedMessage(null)
    setInput('')
  }

  async function copyMessage(message, index) {
    try {
      await navigator.clipboard.writeText(message.content)
      setCopiedMessage(index)
      window.setTimeout(() => setCopiedMessage(null), 1800)
    } catch {
      setError('Could not copy this response. Please select and copy it manually.')
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    sendMessage(input)
  }

  function handleInputKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendMessage(input)
    }
  }

  const latestAssistant = [...messages].reverse().find((message) => message.role === 'assistant')
  const suggestions = latestAssistant?.suggestions ?? initialMessage.suggestions

  return (
    <div className={`assistant${isOpen ? ' assistant-open' : ''}`}>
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
              <div className="assistant-heading">
                <h2 id="assistant-title">Pawan Studio Consultant</h2>
                <p>Website guidance · English, हिंदी, Hinglish</p>
              </div>
              <label className="assistant-language-label">
                <span className="visually-hidden">Response language</span>
                <select
                  aria-label="Preferred response language"
                  value={language}
                  onChange={(event) => setLanguage(event.target.value)}
                >
                  <option value="auto">Auto</option>
                  <option value="english">English</option>
                  <option value="hindi">हिंदी</option>
                  <option value="hinglish">Hinglish</option>
                </select>
              </label>
              <button
                className="assistant-header-action"
                type="button"
                onClick={clearConversation}
                aria-label="Clear conversation"
                title="Clear conversation"
                disabled={isLoading}
              >
                <RotateCcw size={15} />
              </button>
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
              aria-relevant="additions"
            >
              {messages.map((message, index) => (
                <article
                  className={`assistant-message-wrap assistant-message-wrap-${message.role}`}
                  key={`${message.timestamp}-${index}`}
                >
                  <p className={`assistant-message assistant-message-${message.role}`}>
                    {message.content}
                  </p>
                  <div className="assistant-message-meta">
                    <time dateTime={new Date(message.timestamp).toISOString()}>
                      {formatTime(message.timestamp, language)}
                    </time>
                    {message.source === 'local' && (
                      <span>Local guidance · not AI-generated</span>
                    )}
                    {message.role === 'assistant' && message.source === 'ai' && (
                      <button
                        type="button"
                        className="assistant-copy"
                        onClick={() => copyMessage(message, index)}
                        aria-label="Copy response"
                      >
                        {copiedMessage === index ? <Check size={12} /> : <Copy size={12} />}
                        {copiedMessage === index ? 'Copied' : 'Copy'}
                      </button>
                    )}
                    {message.source === 'info' && <span>Studio information</span>}
                  </div>
                </article>
              ))}
              {isLoading && (
                <div className="assistant-typing" role="status" aria-label="Consultant is typing">
                  <span />
                  <span />
                  <span />
                  <span className="visually-hidden">Preparing a response…</span>
                </div>
              )}
            </div>

            {error && <p className="assistant-error" role="alert">{error}</p>}

            <div className="assistant-quick-questions" aria-label="Suggested questions">
              {suggestions.map((question) => (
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

            <form className="assistant-input-row" onSubmit={handleSubmit}>
              <label className="visually-hidden" htmlFor="assistant-message">
                Your message
              </label>
              <textarea
                ref={inputRef}
                id="assistant-message"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder={
                  language === 'hindi'
                    ? 'अपना सवाल लिखें…'
                    : language === 'hinglish'
                      ? 'Apna sawaal likhein…'
                      : 'Ask about your website…'
                }
                maxLength={1000}
                rows={1}
              />
              <button type="submit" aria-label="Send message" disabled={!input.trim() || isLoading}>
                <Send size={16} />
              </button>
            </form>

            <p className="assistant-privacy">
              {isAssistantUnavailable
                ? 'The AI service is unavailable. New messages stay in this browser and receive clearly labeled local guidance.'
                : 'Messages go to the configured AI service; avoid sharing personal details.'}
            </p>
            <div className="assistant-contact">
              <a href="/#contact" onClick={() => setIsOpen(false)}>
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
        aria-label={isOpen ? 'Close Pawan Studio Consultant' : 'Open Pawan Studio Consultant'}
        aria-expanded={isOpen}
        aria-controls={isOpen ? 'pawan-assistant-panel' : undefined}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? <X size={21} /> : <MessageCircle size={21} />}
        <span>{isOpen ? 'Close' : 'Ask the Studio'}</span>
      </button>
    </div>
  )
}
