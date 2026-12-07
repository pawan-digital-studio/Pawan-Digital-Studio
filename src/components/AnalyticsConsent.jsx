import { useEffect, useState } from 'react'
import {
  analyticsPreferencesEventName,
  getAnalyticsConsent,
  isAnalyticsConfigured,
  setAnalyticsConsent,
} from '../utils/analytics.js'

export function AnalyticsConsent() {
  const [consent, setConsent] = useState(getAnalyticsConsent)
  const [isOpen, setIsOpen] = useState(() => getAnalyticsConsent() === null)
  const [error, setError] = useState('')

  useEffect(() => {
    function openPreferences() {
      setError('')
      setIsOpen(true)
    }

    const eventName = analyticsPreferencesEventName()
    window.addEventListener(eventName, openPreferences)
    return () => window.removeEventListener(eventName, openPreferences)
  }, [])

  if (!isAnalyticsConfigured()) return null

  function chooseConsent(nextConsent) {
    try {
      setAnalyticsConsent(nextConsent)
      setConsent(nextConsent)
      setError('')
      setIsOpen(false)
    } catch (consentError) {
      setError(consentError.message)
    }
  }

  if (!isOpen) {
    return (
      <button
        className="analytics-settings-toggle"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        Privacy settings
      </button>
    )
  }

  return (
    <aside
      aria-labelledby="analytics-consent-title"
      className="analytics-consent"
      role="region"
    >
      <h2 id="analytics-consent-title">Optional site analytics</h2>
      <p>
        Google Analytics helps us understand site visits. It stays off unless
        you allow it, and we never send form contents or account details.
      </p>
      {error && <p className="analytics-consent-error" role="alert">{error}</p>}
      <div className="analytics-consent-actions">
        <button
          className="analytics-consent-accept"
          onClick={() => chooseConsent('granted')}
          type="button"
        >
          Allow analytics
        </button>
        <button
          className="analytics-consent-deny"
          onClick={() => chooseConsent('denied')}
          type="button"
        >
          Decline
        </button>
        {consent && (
          <button
            className="analytics-consent-close"
            onClick={() => setIsOpen(false)}
            type="button"
          >
            Close
          </button>
        )}
      </div>
    </aside>
  )
}
