const services = [
  {
    title: 'Business Website Development',
    description: 'A considered, responsive website that communicates what you do and makes it easy for visitors to get in touch.',
    deliverables: [
      'Responsive page design',
      'Service and business information',
      'Contact and enquiry pathways',
    ],
  },
  {
    title: 'E-commerce & Product Catalogue',
    description: 'A clear online home for your products, with considered catalogue layouts and simple product discovery.',
    deliverables: [
      'Product and collection layouts',
      'Category-based browsing',
      'Product enquiry or purchase pathways',
    ],
  },
  {
    title: 'Portfolio & Personal Website',
    description: 'A distinctive way to introduce yourself, share selected work, and help the right people reach you.',
    deliverables: [
      'Personal or studio introduction',
      'Selected work presentation',
      'About and contact sections',
    ],
  },
  {
    title: 'Website Redesign & Maintenance',
    description: 'Refresh an existing website and support its upkeep with considered updates, improvements, and fixes.',
    deliverables: [
      'Existing-site review',
      'Visual and content refresh',
      'Website updates and fixes',
    ],
  },
]

const projects = [
  {
    title: 'Urban Threads',
    projectType: 'Concept Demo',
    description: 'A modern e-commerce storefront concept designed for a fashion boutique.',
    technologies: ['React', 'Vite', 'JavaScript', 'Tailwind CSS', 'Lucide React'],
  },
  {
    title: 'Morrow House',
    projectType: 'Concept Demo',
    description: 'A warm, editorial storefront concept for a considered homeware collection.',
    technologies: ['React', 'CSS', 'Vite'],
  },
  {
    title: 'Field Notes',
    projectType: 'Concept Demo',
    description: 'A welcoming digital home for an independent neighborhood coffee roaster.',
    technologies: ['React', 'CSS', 'Vite'],
  },
  {
    title: 'Form & Found',
    projectType: 'Concept Demo',
    description: 'A confident, minimal portfolio concept that gives the work room to speak.',
    technologies: ['React', 'CSS', 'Vite'],
  },
]


const requestWindowMs = 10 * 60 * 1000
const requestLimit = 12
const clientRequests = new Map()
const maxBodyBytes = 20_000
const maxHistoryMessages = 12
const maxMessageLength = 1000
const maxTrackedClients = 1000

function getKnowledge() {
  const serviceDetails = services
    .map((service) => `- ${service.title}: ${service.description} Deliverables: ${service.deliverables.join('; ')}`)
    .join('\n')
  const projectDetails = projects
    .map((project) => `- ${project.title} (${project.projectType}): ${project.description} Technologies: ${project.technologies.join(', ')}`)
    .join('\n')

  return `Pawan Digital Studio's listed services:\n${serviceDetails}\n\nExisting portfolio projects:\n${projectDetails}`
}

function getClientKey(request) {
  const forwardedFor = request.headers['x-forwarded-for']
  return Array.isArray(forwardedFor)
    ? forwardedFor[0]
    : typeof forwardedFor === 'string'
      ? forwardedFor.split(',')[0].trim()
      : 'unknown'
}

function isRateLimited(clientKey, now = Date.now()) {
  for (const [key, timestamps] of clientRequests) {
    const recent = timestamps.filter((timestamp) => now - timestamp < requestWindowMs)
    if (recent.length) {
      clientRequests.set(key, recent)
    } else {
      clientRequests.delete(key)
    }
  }

  const recentRequests = clientRequests.get(clientKey) ?? []
  if (recentRequests.length >= requestLimit) {
    return true
  }
  if (!clientRequests.has(clientKey) && clientRequests.size >= maxTrackedClients) {
    return true
  }

  clientRequests.set(clientKey, [...recentRequests, now])
  return false
}

function normalizeHistory(history, latestMessage) {
  if (history === undefined) {
    return [{ role: 'user', content: latestMessage }]
  }

  if (!Array.isArray(history) || history.length > maxHistoryMessages) {
    return null
  }

  const normalized = []
  for (const item of history) {
    if (
      !item ||
      !['user', 'assistant'].includes(item.role) ||
      typeof item.content !== 'string' ||
      !item.content.trim() ||
      item.content.length > maxMessageLength
    ) {
      return null
    }
    normalized.push({ role: item.role, content: item.content.trim() })
  }

  const lastMessage = normalized[normalized.length - 1]
  if (lastMessage?.role !== 'user' || lastMessage.content !== latestMessage) {
    normalized.push({ role: 'user', content: latestMessage })
  }

  return normalized.slice(-maxHistoryMessages)
}

function parseAssistantReply(content) {
  if (typeof content !== 'string' || !content.trim()) {
    return null
  }

  try {
    const parsed = JSON.parse(content)
    if (typeof parsed.reply === 'string' && parsed.reply.trim()) {
      const suggestions = Array.isArray(parsed.suggestions)
        ? parsed.suggestions
          .filter((suggestion) => typeof suggestion === 'string' && suggestion.trim())
          .map((suggestion) => suggestion.trim().slice(0, 120))
          .slice(0, 3)
        : []
      return { reply: parsed.reply.trim(), suggestions }
    }
    return null
  } catch {
    return { reply: content.trim(), suggestions: [] }
  }
}

function getSystemPrompt(language) {
  return `You are the AI business consultant for Pawan Digital Studio. Give useful, natural advice about planning a website, using only the verified studio information below.

Language preference: "${language}". If it is "auto", detect the visitor's language from their messages, including Hindi written in Devanagari and Roman-script Hinglish. Reply naturally in the language and script they use; follow a directly selected English, Hindi, or Hinglish preference.

Consultation:
- Help with business websites, e-commerce/product catalogues, portfolio sites, website features, responsive design, SEO, and the development process.
- Use the listed service descriptions and portfolio data as the only source of studio-specific claims.
- Do not invent prices, services, delivery dates, guarantees, client work, customer reviews, or project outcomes. If asked about pricing, say no fixed price is provided and it depends on scope; direct the visitor to the contact form.
- Ask at most one relevant clarifying question at a time. For a visitor planning a website, learn the business type, desired features, then approximate budget over natural follow-up turns. Do not request names, phone numbers, or other personal information in chat.
- When appropriate, invite them to continue through the contact form at /#contact. Do not claim that an enquiry has been sent.
- Be concise by default. Give structured, detailed analysis when requested, while staying within the known facts.
- Avoid repeating greetings, boilerplate, or the same follow-up. Suggest 1–3 useful next questions based on the conversation.

Return only a JSON object with this shape: {"reply":"your answer","suggestions":["follow-up question"]}.

Verified studio information:
${getKnowledge()}`
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('Content-Type', 'application/json; charset=utf-8')

  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    return response.status(405).json({ error: 'Method not allowed.' })
  }

  const contentLength = Number(request.headers['content-length'] ?? 0)
  if (contentLength > maxBodyBytes) {
    return response.status(413).json({ error: 'Request is too large.' })
  }

  let body = request.body
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body)
    } catch {
      return response.status(400).json({ error: 'Invalid JSON body.' })
    }
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return response.status(400).json({ error: 'Request body must be a JSON object.' })
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > maxBodyBytes) {
    return response.status(413).json({ error: 'Request is too large.' })
  }

  const message = typeof body?.message === 'string' ? body.message.trim() : ''
  if (!message || message.length > maxMessageLength) {
    return response.status(400).json({ error: 'Message must contain 1–1000 characters.' })
  }

  const history = normalizeHistory(body.history, message)
  if (!history) {
    return response.status(400).json({ error: 'Conversation history is invalid or too long.' })
  }

  const language = ['auto', 'english', 'hindi', 'hinglish'].includes(body.language)
    ? body.language
    : 'auto'
  if (isRateLimited(getClientKey(request))) {
    return response.status(429).json({ error: 'Too many requests. Please try again shortly.' })
  }

  const apiKey = process.env.AI_API_KEY
  const model = process.env.AI_MODEL
  if (!apiKey || !model) {
    return response.status(503).json({ error: 'The AI provider is not configured.' })
  }

  const apiUrl = process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions'
  let parsedUrl
  try {
    parsedUrl = new URL(apiUrl)
  } catch {
    return response.status(500).json({ error: 'The AI provider URL is invalid.' })
  }
  if (parsedUrl.protocol !== 'https:') {
    return response.status(500).json({ error: 'The AI provider URL must use HTTPS.' })
  }

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)

  try {
    const providerResponse = await fetch(parsedUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: getSystemPrompt(language) },
          ...history,
        ],
        temperature: 0.6,
        max_tokens: 700,
      }),
    })

    if (!providerResponse.ok) {
      console.error(`Assistant provider returned HTTP ${providerResponse.status}.`)
      return response.status(502).json({ error: 'The AI service could not complete this request.' })
    }

    const payload = await providerResponse.json()
    const result = parseAssistantReply(payload.choices?.[0]?.message?.content)
    if (!result) {
      return response.status(502).json({ error: 'The AI service returned an empty response.' })
    }

    return response.status(200).json(result)
  } catch (error) {
    console.error(
      error.name === 'AbortError'
        ? 'Assistant provider request timed out.'
        : 'Assistant provider request failed.',
    )
    return response.status(502).json({ error: 'The AI service is temporarily unavailable.' })
  } finally {
    clearTimeout(timeout)
  }
}
