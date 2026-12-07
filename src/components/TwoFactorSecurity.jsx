import { useEffect, useState } from 'react'
import { KeyRound, ShieldCheck } from 'lucide-react'
import { authRequest } from '../utils/authApi.js'

function RecoveryCodes({ codes, onDismiss }) {
  if (!codes) return null

  return (
    <div className="two-factor-recovery" aria-live="polite">
      <h3>Save your recovery codes</h3>
      <p>Each code works once. Store them somewhere safe; they will not be shown again.</p>
      <ol>
        {codes.map((code) => <li key={code}><code>{code}</code></li>)}
      </ol>
      <button className="account-submit account-submit-secondary" onClick={onDismiss} type="button">
        I have saved these codes
      </button>
    </div>
  )
}

export function TwoFactorSecurity() {
  const [enabled, setEnabled] = useState(false)
  const [setup, setSetup] = useState(null)
  const [recoveryCodes, setRecoveryCodes] = useState(null)
  const [verificationCode, setVerificationCode] = useState('')
  const [regeneratePassword, setRegeneratePassword] = useState('')
  const [regenerateCode, setRegenerateCode] = useState('')
  const [disablePassword, setDisablePassword] = useState('')
  const [disableCode, setDisableCode] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    authRequest('/2fa/status')
      .then((result) => {
        if (active) setEnabled(result.enabled)
      })
      .catch((requestError) => {
        if (active) setError(requestError.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  async function handleSetup() {
    setError('')
    setMessage('')
    setBusy(true)
    try {
      setSetup(await authRequest('/2fa/setup', { method: 'POST', body: {} }))
      setVerificationCode('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleEnable(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await authRequest('/2fa/enable', {
        method: 'POST',
        body: { code: verificationCode },
      })
      setEnabled(result.enabled)
      setSetup(null)
      setVerificationCode('')
      setRecoveryCodes(result.recoveryCodes)
      setMessage('Two-factor authentication is enabled.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleRegenerate(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await authRequest('/2fa/recovery-codes', {
        method: 'POST',
        body: { password: regeneratePassword, code: regenerateCode },
      })
      setRecoveryCodes(result.recoveryCodes)
      setRegeneratePassword('')
      setRegenerateCode('')
      setMessage('New recovery codes have been generated. Previous codes no longer work.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDisable(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      await authRequest('/2fa/disable', {
        method: 'POST',
        body: { password: disablePassword, code: disableCode },
      })
      setEnabled(false)
      setRecoveryCodes(null)
      setDisablePassword('')
      setDisableCode('')
      setMessage('Two-factor authentication has been disabled.')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  function dismissRecoveryCodes() {
    setRecoveryCodes(null)
    setMessage('')
  }

  return (
    <section className="account-card two-factor-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><ShieldCheck size={18} /></span>
        <div>
          <p className="account-kicker">Security</p>
          <h2>Two-factor authentication</h2>
        </div>
      </div>
      <p className="account-card-copy">
        Add an authenticator app as an extra sign-in check.
        {loading ? ' Checking status…' : enabled ? ' Status: enabled.' : ' Status: disabled.'}
      </p>

      {!loading && !enabled && !setup && (
        <button
          className="account-submit"
          disabled={busy}
          onClick={handleSetup}
          type="button"
        >
          Set up 2FA <KeyRound size={16} />
        </button>
      )}

      {setup && (
        <div className="two-factor-setup">
          <p className="account-card-copy">
            Scan with Google Authenticator or Microsoft Authenticator, or enter the setup key.
            Complete setup within 10 minutes.
          </p>
          <img
            className="two-factor-qr"
            src={setup.qrCodeDataUrl}
            alt="Authenticator setup QR code"
          />
          <label className="account-field">
            <span>Manual setup key</span>
            <code className="two-factor-manual-key">{setup.manualKey}</code>
          </label>
          <form className="account-form" onSubmit={handleEnable}>
            <label className="account-field" htmlFor="two-factor-enable-code">
              <span>Authenticator code</span>
              <input
                autoComplete="one-time-code"
                id="two-factor-enable-code"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setVerificationCode(event.target.value)}
                pattern="[0-9]{6}"
                required
                value={verificationCode}
              />
            </label>
            <button className="account-submit" disabled={busy} type="submit">
              Verify and enable <ShieldCheck size={16} />
            </button>
          </form>
        </div>
      )}

      {enabled && (
        <div className="two-factor-actions">
          <form className="account-form" onSubmit={handleRegenerate}>
            <h3>Regenerate recovery codes</h3>
            <p className="account-card-copy">
              This replaces every existing recovery code. Your current password and authenticator code are required.
            </p>
            <label className="account-field" htmlFor="two-factor-regenerate-password">
              <span>Current password</span>
              <input
                autoComplete="current-password"
                id="two-factor-regenerate-password"
                maxLength={128}
                onChange={(event) => setRegeneratePassword(event.target.value)}
                required
                type="password"
                value={regeneratePassword}
              />
            </label>
            <label className="account-field" htmlFor="two-factor-regenerate-code">
              <span>Authenticator code</span>
              <input
                autoComplete="one-time-code"
                id="two-factor-regenerate-code"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setRegenerateCode(event.target.value)}
                pattern="[0-9]{6}"
                required
                value={regenerateCode}
              />
            </label>
            <button className="account-submit account-submit-secondary" disabled={busy} type="submit">
              Regenerate codes
            </button>
          </form>

          <form className="account-form two-factor-disable" onSubmit={handleDisable}>
            <h3>Disable 2FA</h3>
            <label className="account-field" htmlFor="two-factor-disable-password">
              <span>Current password</span>
              <input
                autoComplete="current-password"
                id="two-factor-disable-password"
                maxLength={128}
                onChange={(event) => setDisablePassword(event.target.value)}
                required
                type="password"
                value={disablePassword}
              />
            </label>
            <label className="account-field" htmlFor="two-factor-disable-code">
              <span>Authenticator code</span>
              <input
                autoComplete="one-time-code"
                id="two-factor-disable-code"
                inputMode="numeric"
                maxLength={6}
                onChange={(event) => setDisableCode(event.target.value)}
                pattern="[0-9]{6}"
                required
                value={disableCode}
              />
            </label>
            <button className="account-submit account-submit-secondary" disabled={busy} type="submit">
              Disable 2FA
            </button>
          </form>
        </div>
      )}

      {recoveryCodes && (
        <RecoveryCodes codes={recoveryCodes} onDismiss={dismissRecoveryCodes} />
      )}
      {message && <p className="account-success" role="status">{message}</p>}
      {error && <p className="account-error" role="alert">{error}</p>}
    </section>
  )
}
