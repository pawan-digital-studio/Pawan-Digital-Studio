import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, KeyRound, MailCheck, UserRound } from 'lucide-react'
import { useSession } from '../context/useSession.js'
import { GoogleSignInButton } from './GoogleSignInButton.jsx'
import { authRequest } from '../utils/authApi.js'
import {
  validatePasswordConfirmation,
  validateRegistrationInput,
} from '../utils/authValidation.js'
import './AccountSettings.css'
import './AuthPages.css'

export function AuthPasswordField({
  autoComplete,
  id,
  label,
  maxLength = 128,
  minLength,
  onChange,
  required = true,
  value,
}) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="account-field auth-password-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-password-control">
        <input
          autoComplete={autoComplete}
          id={id}
          maxLength={maxLength}
          minLength={minLength}
          onChange={onChange}
          required={required}
          type={visible ? 'text' : 'password'}
          value={value}
        />
        <button
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={visible}
          className="auth-password-toggle"
          onClick={() => setVisible((current) => !current)}
          type="button"
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  )
}

function AuthPageFrame({ children, kicker, title, description }) {
  return (
    <section className="account-page section-pad">
      <div className="shell auth-page-shell">
        <div className="account-page-heading">
          <p className="account-kicker">{kicker}</p>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {children}
      </div>
    </section>
  )
}

export function SignupPage() {
  const { loading, signInWithGoogle, user } = useSession()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)

  async function handleGoogleCredential(credential) {
    setError('')
    setGoogleBusy(true)
    try {
      const result = await signInWithGoogle(credential)
      if (result.requiresTwoFactor) {
        window.location.assign('/verify-2fa')
        return
      }
      window.location.assign('/account')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setGoogleBusy(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setResult(null)
    const validationError = validateRegistrationInput({
      name,
      email,
      phone,
      password,
      confirmPassword,
    })
    if (validationError) {
      setError(validationError)
      return
    }

    setBusy(true)
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        password,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      }
      setResult(await authRequest('/register', { method: 'POST', body: payload }))
      setPassword('')
      setConfirmPassword('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="Create a customer account to keep your profile and preferences in one place."
      kicker="Customer registration"
      title="Create your account"
    >
      {loading ? (
        <div className="account-card account-loading" role="status">Checking your account…</div>
      ) : user ? (
        <section className="account-card auth-result-card">
          <p className="account-card-copy">You’re already signed in.</p>
          <a className="account-submit" href="/account">
            Go to settings <ArrowRight size={16} />
          </a>
        </section>
      ) : result ? (
        <section className="account-card auth-result-card" role="status">
          <span className="account-card-icon"><MailCheck size={18} /></span>
          <h2>Account created</h2>
          <p className="account-card-copy">
            {result.verificationEmailSent
              ? `We sent a verification link to ${result.user.email}. Verify your email before you continue.`
              : 'Your account was created, but we could not send the verification email. Sign in and request another verification email when mail delivery is available.'}
          </p>
          <a className="account-submit" href="/account">
            Continue to login <ArrowRight size={16} />
          </a>
        </section>
      ) : (
        <section className="account-card auth-form-card">
          <div className="account-card-heading">
            <span className="account-card-icon"><UserRound size={18} /></span>
            <div>
              <p className="account-kicker">Customer access</p>
              <h2>Sign up</h2>
            </div>
          </div>
          <p className="account-card-copy">
            Registration creates a customer account. Admin access is managed separately.
          </p>
          <GoogleSignInButton disabled={busy || googleBusy} onCredential={handleGoogleCredential} />
          <form className="account-form" onSubmit={handleSubmit}>
            <label className="account-field" htmlFor="signup-name">
              <span>Name</span>
              <input
                autoComplete="name"
                id="signup-name"
                maxLength={100}
                minLength={2}
                onChange={(event) => setName(event.target.value)}
                required
                value={name}
              />
            </label>
            <label className="account-field" htmlFor="signup-email">
              <span>Email address</span>
              <input
                autoComplete="email"
                id="signup-email"
                maxLength={254}
                onChange={(event) => setEmail(event.target.value)}
                required
                type="email"
                value={email}
              />
            </label>
            <label className="account-field" htmlFor="signup-phone">
              <span>Phone number <small>Optional</small></span>
              <input
                autoComplete="tel"
                id="signup-phone"
                maxLength={24}
                onChange={(event) => setPhone(event.target.value)}
                type="tel"
                value={phone}
              />
            </label>
            <AuthPasswordField
              autoComplete="new-password"
              id="signup-password"
              label="Password"
              minLength={12}
              onChange={(event) => setPassword(event.target.value)}
              value={password}
            />
            <AuthPasswordField
              autoComplete="new-password"
              id="signup-confirm-password"
              label="Confirm password"
              minLength={12}
              onChange={(event) => setConfirmPassword(event.target.value)}
              value={confirmPassword}
            />
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="account-submit" disabled={busy} type="submit">
              {busy ? 'Creating account…' : 'Create account'} <ArrowRight size={16} />
            </button>
          </form>
          <p className="auth-form-footer">
            Existing account? <a href="/account">Sign in</a>
          </p>
        </section>
      )}
    </AuthPageFrame>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setBusy(true)
    try {
      const result = await authRequest('/forgot-password', {
        method: 'POST',
        body: { email },
      })
      setMessage(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="We’ll send a one-time reset link if an eligible account matches that email."
      kicker="Account recovery"
      title="Forgot your password?"
    >
      <section className="account-card auth-form-card">
        <div className="account-card-heading">
          <span className="account-card-icon"><KeyRound size={18} /></span>
          <div>
            <p className="account-kicker">Password reset</p>
            <h2>Request a reset link</h2>
          </div>
        </div>
        <form className="account-form" onSubmit={handleSubmit}>
          <label className="account-field" htmlFor="forgot-email">
            <span>Email address</span>
            <input
              autoComplete="email"
              id="forgot-email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>
          {message && <p className="account-success" role="status">{message}</p>}
          {error && <p className="account-error" role="alert">{error}</p>}
          <button className="account-submit" disabled={busy} type="submit">
            {busy ? 'Sending…' : 'Send reset link'} <ArrowRight size={16} />
          </button>
        </form>
        <p className="auth-form-footer"><a href="/account">Return to login</a></p>
      </section>
    </AuthPageFrame>
  )
}

export function ResetPasswordPage() {
  const token = new URLSearchParams(window.location.search).get('token') || ''
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const validationError = validatePasswordConfirmation(password, confirmPassword)
    if (validationError) {
      setError(validationError)
      return
    }
    if (!token) {
      setError('This reset link is missing its token. Request a new link to continue.')
      return
    }

    setBusy(true)
    try {
      const result = await authRequest('/reset-password', {
        method: 'POST',
        body: { token, password },
      })
      setMessage(result.message)
      setPassword('')
      setConfirmPassword('')
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="Choose a new password for your Pawan Digital Studio account."
      kicker="Account recovery"
      title="Reset your password"
    >
      <section className="account-card auth-form-card">
        <div className="account-card-heading">
          <span className="account-card-icon"><KeyRound size={18} /></span>
          <div>
            <p className="account-kicker">New password</p>
            <h2>Set a secure password</h2>
          </div>
        </div>
        <form className="account-form" onSubmit={handleSubmit}>
          <AuthPasswordField
            autoComplete="new-password"
            id="reset-password"
            label="New password"
            minLength={12}
            onChange={(event) => setPassword(event.target.value)}
            value={password}
          />
          <AuthPasswordField
            autoComplete="new-password"
            id="reset-confirm-password"
            label="Confirm new password"
            minLength={12}
            onChange={(event) => setConfirmPassword(event.target.value)}
            value={confirmPassword}
          />
          {message && <p className="account-success" role="status">{message}</p>}
          {error && <p className="account-error" role="alert">{error}</p>}
          <button className="account-submit" disabled={busy || Boolean(message)} type="submit">
            {busy ? 'Updating…' : 'Reset password'} <ArrowRight size={16} />
          </button>
        </form>
        <p className="auth-form-footer"><a href="/account">Return to login</a></p>
      </section>
    </AuthPageFrame>
  )
}

export function VerifyEmailPage() {
  const token = new URLSearchParams(window.location.search).get('token') || ''
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleVerify() {
    setError('')
    setBusy(true)
    try {
      const result = await authRequest('/verify-email', {
        method: 'POST',
        body: { token },
      })
      setMessage(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="Confirm your email address to complete customer account setup."
      kicker="Email verification"
      title="Verify your email"
    >
      <section className="account-card auth-result-card">
        <span className="account-card-icon"><MailCheck size={18} /></span>
        {message ? (
          <>
            <h2>Email verified</h2>
            <p className="account-success" role="status">{message}</p>
            <a className="account-submit" href="/account">
              Continue to login <ArrowRight size={16} />
            </a>
          </>
        ) : (
          <>
            <h2>Confirm your email</h2>
            <p className="account-card-copy">
              The verification link can be used once and expires after 24 hours.
            </p>
            {error && <p className="account-error" role="alert">{error}</p>}
            {!token && <p className="account-error" role="alert">This link is missing its verification token.</p>}
            <button
              className="account-submit"
              disabled={busy || !token}
              onClick={handleVerify}
              type="button"
            >
              {busy ? 'Verifying…' : 'Verify email'} <ArrowRight size={16} />
            </button>
            <p className="auth-form-footer"><a href="/account">Return to login</a></p>
          </>
        )}
      </section>
    </AuthPageFrame>
  )
}
