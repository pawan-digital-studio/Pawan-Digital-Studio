const consentStorageKey = 'pds-analytics-consent'
const measurementId = (import.meta.env?.VITE_GA4_MEASUREMENT_ID || '').trim()
const preferencesEvent = 'pds:open-analytics-preferences'
let consent = readConsent()
let initialized = false
let lastPageView = ''

function readConsent() {
  if (typeof window === 'undefined') return null

  try {
    const storedConsent = window.localStorage.getItem(consentStorageKey)
    return storedConsent === 'granted' || storedConsent === 'denied'
      ? storedConsent
      : null
  } catch {
    return null
  }
}

function ensureGoogleTag() {
  if (!isAnalyticsConfigured() || consent !== 'granted' || initialized) return

  window.dataLayer = window.dataLayer || []
  window.gtag = window.gtag || function gtag() {
    window.dataLayer.push(arguments)
  }

  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  window.gtag('js', new Date())
  window.gtag('consent', 'update', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  })
  window.gtag('config', measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  })

  if (!document.getElementById('pds-google-tag')) {
    const script = document.createElement('script')
    script.id = 'pds-google-tag'
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`
    script.addEventListener('error', () => {
      console.error('Google Analytics could not load. Check the network and Measurement ID.')
    })
    document.head.append(script)
  }

  initialized = true
}

function sendEvent(name, parameters) {
  if (!isAnalyticsConfigured() || consent !== 'granted') return
  ensureGoogleTag()
  window.gtag('event', name, parameters)
}

export function isAnalyticsConfigured() {
  return /^G-[A-Z0-9]+$/.test(measurementId)
}

export function getAnalyticsConsent() {
  return consent
}

export function setAnalyticsConsent(nextConsent) {
  if (nextConsent !== 'granted' && nextConsent !== 'denied') {
    throw new TypeError('Analytics consent must be granted or denied.')
  }
  if (!isAnalyticsConfigured()) return

  try {
    window.localStorage.setItem(consentStorageKey, nextConsent)
  } catch {
    throw new Error('Your privacy choice could not be saved. Analytics remain disabled.')
  }

  consent = nextConsent
  if (nextConsent === 'denied') {
    lastPageView = ''
    if (initialized) {
      window.gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
      })
    }
    return
  }

  ensureGoogleTag()
  trackPageView()
}

export function openAnalyticsPreferences() {
  if (isAnalyticsConfigured() && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(preferencesEvent))
  }
}

export function analyticsPreferencesEventName() {
  return preferencesEvent
}

export function trackPageView(path = window.location.pathname) {
  if (!isAnalyticsConfigured() || consent !== 'granted') return

  const pageUrl = new URL(path, window.location.origin)
  const demoSlug = pageUrl.searchParams.get('demo')
  const safePath = demoSlug && /^[a-z0-9-]+$/.test(demoSlug)
    ? `${pageUrl.pathname}?demo=${encodeURIComponent(demoSlug)}`
    : pageUrl.pathname
  if (lastPageView === safePath) return
  lastPageView = safePath

  const pageViewParameters = {
    page_title: document.title,
    page_location: new URL(safePath, window.location.origin).href,
    page_path: safePath,
  }
  if (document.referrer) {
    try {
      pageViewParameters.page_referrer = new URL(document.referrer).origin
    } catch {
      pageViewParameters.page_referrer = ''
    }
  }
  sendEvent('page_view', pageViewParameters)
}

export function trackContactSuccess() {
  sendEvent('generate_lead', { form_name: 'project_enquiry' })
}

export function trackWhatsAppClick(placement) {
  sendEvent('whatsapp_contact_click', { placement })
}

export function trackProjectDemoClick(projectSlug) {
  sendEvent('project_demo_click', { project_slug: projectSlug })
}

export function trackMainCtaClick(placement) {
  sendEvent('main_cta_click', { placement })
}
