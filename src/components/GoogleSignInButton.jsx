import { useEffect, useRef, useState } from 'react'

const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
const scriptUrl = 'https://accounts.google.com/gsi/client'

export function GoogleSignInButton({ disabled = false, onCredential }) {
  const buttonRef = useRef(null)
  const credentialHandler = useRef(onCredential)
  const [ready, setReady] = useState(Boolean(window.google?.accounts?.id))
  const [loadError, setLoadError] = useState('')

  useEffect(() => { credentialHandler.current = onCredential }, [onCredential])

  useEffect(() => {
    if (!clientId) return undefined
    let active = true
    let script = document.querySelector(`script[src="${scriptUrl}"]`)
    if (!script) {
      script = document.createElement('script')
      script.src = scriptUrl
      script.async = true
      script.defer = true
      document.head.append(script)
    }
    const initialize = () => {
      if (!active) return
      if (!window.google?.accounts?.id || !buttonRef.current) {
        setLoadError('Google sign-in could not be initialized. Use email and password instead.')
        setReady(true)
        return
      }
      try {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: ({ credential }) => {
            if (credential) credentialHandler.current(credential)
          },
          ux_mode: 'popup',
        })
        window.google.accounts.id.renderButton(buttonRef.current, {
          type: 'standard',
          theme: document.documentElement.dataset.theme === 'light' ? 'outline' : 'filled_black',
          size: 'large',
          shape: 'rectangular',
          text: 'continue_with',
          width: Math.min(buttonRef.current.clientWidth || 360, 380),
          logo_alignment: 'left',
        })
        setReady(true)
      } catch {
        setLoadError('Google sign-in could not be initialized. Check the OAuth client configuration or use email and password.')
        setReady(true)
      }
    }
    const handleError = () => {
      setLoadError('Google sign-in could not be loaded. Use email and password instead.')
      setReady(true)
    }
    if (window.google?.accounts?.id) initialize()
    else {
      script.addEventListener('load', initialize)
      script.addEventListener('error', handleError)
    }
    return () => {
      active = false
      script?.removeEventListener('load', initialize)
      script?.removeEventListener('error', handleError)
    }
  }, [])

  if (!clientId) {
    return (
      <div className="google-signin google-signin-is-unavailable">
        <button className="google-signin-placeholder" disabled type="button">
          <span aria-hidden="true" className="google-signin-mark">G</span>
          Continue with Google
        </button>
        <p className="google-signin-unavailable" role="status">
          Google sign-in setup is pending for this site.
        </p>
        <div aria-hidden="true" className="google-signin-label"><span>OR</span></div>
      </div>
    )
  }
  return (
    <div className={`google-signin${disabled ? ' is-disabled' : ''}`}>
      <div aria-busy={!ready} className="google-signin-button" ref={buttonRef} />
      <div aria-hidden="true" className="google-signin-label"><span>OR</span></div>
      {loadError && <p className="account-error" role="status">{loadError}</p>}
    </div>
  )
}
