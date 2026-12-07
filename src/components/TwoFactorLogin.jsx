import { useState } from 'react'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import { useSession } from '../context/useSession.js'

export function TwoFactorLogin() {
  const { completeTwoFactorLogin } = useSession()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await completeTwoFactorLogin(code.trim())
      window.location.assign('/account')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account-page section-pad">
      <div className="shell two-factor-login-shell">
        <section className="account-card">
          <div className="account-card-heading">
            <span className="account-card-icon"><ShieldCheck size={18} /></span>
            <div>
              <p className="account-kicker">Sign-in verification</p>
              <h1>Verify your identity</h1>
            </div>
          </div>
          <p className="account-card-copy">
            Enter the code from your authenticator app or use one of your recovery codes.
          </p>
          <form className="account-form" onSubmit={handleSubmit}>
            <label className="account-field" htmlFor="login-two-factor-code">
              <span>Authenticator or recovery code</span>
              <input
                autoComplete="one-time-code"
                autoFocus
                id="login-two-factor-code"
                maxLength={24}
                onChange={(event) => setCode(event.target.value)}
                required
                value={code}
              />
            </label>
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="account-submit" disabled={busy} type="submit">
              Verify and sign in <ArrowRight size={16} />
            </button>
            <a className="two-factor-back-link" href="/account">Return to account sign in</a>
          </form>
        </section>
      </div>
    </section>
  )
}
