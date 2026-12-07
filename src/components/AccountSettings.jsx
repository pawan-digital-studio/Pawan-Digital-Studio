import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Bell,
  Building2,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  Palette,
  ShieldCheck,
  Smartphone,
  UserRound,
} from 'lucide-react'
import { useSession } from '../context/useSession.js'
import { useTheme } from '../context/useTheme.js'
import { authRequest } from '../utils/authApi.js'
import { contactDetails } from '../data/contact.js'
import { socialLinks } from '../data/socialLinks.js'
import {
  adminSettingsSectionUrl,
  changePasswordAndNavigate,
  resolveAdminSettingsSection,
  resolveSettingsSection,
  settingsSectionUrl,
} from '../utils/settingsNavigation.js'
import { AuthPasswordField } from './AuthPages.jsx'
import { GoogleSignInButton } from './GoogleSignInButton.jsx'
import { TwoFactorSecurity } from './TwoFactorSecurity.jsx'
import './AccountSettings.css'

const themeLabels = {
  light: 'Light',
  dark: 'Dark',
  system: 'System',
}

const settingsGroups = [
  {
    label: 'Account',
    sections: [
      { id: 'profile', label: 'Profile', Icon: UserRound },
      { id: 'security', label: 'Security', Icon: ShieldCheck },
    ],
  },
  {
    label: 'Preferences',
    sections: [
      { id: 'notifications', label: 'Notifications', Icon: Bell },
      { id: 'appearance', label: 'Appearance', Icon: Palette },
    ],
  },
]
const adminSettingsGroups = [
  {
    label: 'Studio',
    sections: [
      { id: 'general', label: 'General business', Icon: Building2 },
      { id: 'support', label: 'Support & communication', Icon: MessageCircle },
    ],
  },
  {
    label: 'Account',
    sections: [
      { id: 'admin-profile', label: 'Admin profile', Icon: UserRound },
      { id: 'account-security', label: 'Account & password', Icon: KeyRound },
    ],
  },
  {
    label: 'Security',
    sections: [
      { id: 'email-2fa', label: 'Email & two-factor', Icon: ShieldCheck },
      { id: 'sessions', label: 'Security & sessions', Icon: Smartphone },
    ],
  },
  {
    label: 'Preferences',
    sections: [
      { id: 'notifications', label: 'Notifications', Icon: Bell },
      { id: 'appearance', label: 'Appearance', Icon: Palette },
    ],
  },
]
function readSettingsSection(adminMode) {
  if (adminMode) return resolveAdminSettingsSection(window.location.search)
  return resolveSettingsSection(window.location.search)
}

function ThemeSelector({ onChange, preference, storageError, error, saving, message }) {
  return (
    <section className="account-card account-theme-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><Palette size={18} /></span>
        <div>
          <p className="account-kicker">Appearance</p>
          <h2>Theme preference</h2>
        </div>
      </div>
      <p className="account-card-copy">
        Choose a look for this device. Your selection is saved and System follows your device appearance.
      </p>
      <label className="account-field" htmlFor="theme-preference">
        <span>Color theme</span>
        <select
          disabled={saving}
          id="theme-preference"
          onChange={(event) => onChange(event.target.value)}
          value={preference}
        >
          {Object.entries(themeLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </label>
      {storageError && <p className="account-error" role="status">{storageError}</p>}
      {error && <p className="account-error" role="alert">{error}</p>}
      {message && <p className="account-success" role="status">{message}</p>}
    </section>
  )
}

function ProfileCard({
  onResendVerification,
  onSignOut,
  signOutBusy,
  signOutError,
  updateProfile,
  user,
  verificationError,
  verificationMessage,
  loginMessage,
  verificationBusy,
}) {
  const [name, setName] = useState(user.name)
  const [phone, setPhone] = useState(user.phone || '')
  const [profileMessage, setProfileMessage] = useState('')
  const [profileError, setProfileError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleProfileSave(event) {
    event.preventDefault()
    setProfileError('')
    setProfileMessage('')
    if (saving) return
    setSaving(true)
    try {
      await updateProfile({ name, phone: phone.trim() || null })
      setProfileMessage('Your profile has been updated.')
    } catch (error) {
      setProfileError(error.message)
    } finally {
      setSaving(false)
    }
  }

  function cancelProfileEdit() {
    setName(user.name)
    setPhone(user.phone || '')
    setProfileMessage('')
    setProfileError('')
  }

  return (
    <section className="account-card account-profile-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><UserRound size={18} /></span>
        <div>
          <p className="account-kicker">Profile</p>
          <h2>Personal details</h2>
        </div>
        <button className="account-signout" disabled={signOutBusy} onClick={onSignOut} type="button">
          <LogOut size={15} /> {signOutBusy ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
      <p className="account-card-copy">
        Signed in as <strong>{user.email}</strong>
        {user.emailVerified ? ' · Email verified' : ' · Email not verified'}
      </p>
      {loginMessage && <p className="account-success" role="status">{loginMessage}</p>}
      {!user.emailVerified && (
        <div className="account-verification">
          <p className="account-card-copy">
            Verify your email to keep your account details current.
          </p>
          <button
            className="account-submit account-submit-secondary"
            disabled={verificationBusy}
            onClick={onResendVerification}
            type="button"
          >
            {verificationBusy ? 'Sending…' : 'Resend verification email'}
          </button>
          {verificationMessage && (
            <p className="account-success" role="status">{verificationMessage}</p>
          )}
          {verificationError && (
            <p className="account-error" role="alert">{verificationError}</p>
          )}
        </div>
      )}
      <form className="account-form" onSubmit={handleProfileSave}>
        <label className="account-field" htmlFor="profile-name">
          <span>Name</span>
          <input
            autoComplete="name"
            id="profile-name"
            maxLength={100}
            minLength={2}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </label>
        <label className="account-field" htmlFor="profile-email">
          <span>Email address</span>
          <input autoComplete="email" id="profile-email" readOnly value={user.email} />
        </label>
        <label className="account-field" htmlFor="profile-phone">
          <span>Phone number <small>Optional</small></span>
          <input
            autoComplete="tel"
            id="profile-phone"
            maxLength={24}
            onChange={(event) => setPhone(event.target.value)}
            type="tel"
            value={phone}
          />
        </label>
        {profileMessage && <p className="account-success" role="status">{profileMessage}</p>}
        {profileError && <p className="account-error" role="alert">{profileError}</p>}
        {signOutError && <p className="account-error" role="alert">{signOutError}</p>}
        <div className="account-form-actions">
          <button className="account-submit" disabled={saving} type="submit">
            {saving ? 'Saving…' : 'Save profile'} <ArrowRight size={16} />
          </button>
          <button
            className="account-submit account-submit-secondary"
            disabled={saving}
            onClick={cancelProfileEdit}
            type="button"
          >
            Cancel
          </button>
        </div>
      </form>
    </section>
  )
}

function SignInPanel({
  onSubmit,
  error,
  message,
  sessionError,
  onEmailChange,
  onPasswordChange,
  email,
  password,
  busy,
  signInBusy,
  onGoogleCredential,
}) {
  return (
    <section className="account-card account-login-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><UserRound size={18} /></span>
        <div>
          <p className="account-kicker">Customer access</p>
          <h2>Sign in to your account</h2>
        </div>
      </div>
      <p className="account-card-copy">
        Your account gives you access to your saved profile and preferences.
      </p>
      <GoogleSignInButton disabled={busy || signInBusy} onCredential={onGoogleCredential} />
      <form className="account-form" onSubmit={onSubmit}>
        <label className="account-field" htmlFor="login-email">
          <span>Email address</span>
          <input
            autoComplete="username"
            id="login-email"
            onChange={onEmailChange}
            required
            type="email"
            value={email}
          />
        </label>
        <AuthPasswordField
          autoComplete="current-password"
          id="login-password"
          label="Password"
          onChange={onPasswordChange}
          value={password}
        />
        <a className="account-inline-link" href="/forgot-password">Forgot password?</a>
        {sessionError && <p className="account-error" role="status">{sessionError}</p>}
        {error && <p className="account-error" role="alert">{error}</p>}
        {message && <p className="account-success" role="status">{message}</p>}
        <button className="account-submit" disabled={busy || signInBusy} type="submit">
          {signInBusy ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} />
        </button>
      </form>
      <p className="auth-form-footer">
        New to Pawan Digital Studio? <a href="/signup">Create account</a>
      </p>
    </section>
  )
}

function SecuritySettings({
  onPasswordChange,
  showTwoFactor = true,
  showPassword = true,
}) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [passwordMessage, setPasswordMessage] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [passwordSaving, setPasswordSaving] = useState(false)

  async function handlePasswordChange(event) {
    event.preventDefault()
    setPasswordError('')
    setPasswordMessage('')
    if (passwordSaving) return
    if (newPassword !== confirmPassword) {
      setPasswordError('The new passwords do not match.')
      return
    }
    setPasswordSaving(true)
    try {
      const result = await onPasswordChange({ currentPassword, newPassword })
      setPasswordMessage(result.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (error) {
      setPasswordError(error.message)
    } finally {
      setPasswordSaving(false)
    }
  }

  function cancelPasswordChange() {
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
    setPasswordMessage('')
    setPasswordError('')
  }

  return (
    <div className="account-settings-stack">
      {showTwoFactor && <TwoFactorSecurity />}
      {showPassword && <section className="account-card account-password-card">
        <div className="account-card-heading">
          <span className="account-card-icon"><KeyRound size={18} /></span>
          <div>
            <p className="account-kicker">Security</p>
            <h2>Change password</h2>
          </div>
        </div>
        <p className="account-card-copy">
          Use your current password to set a new one. Other sessions will be signed out.
        </p>
        <form className="account-form" onSubmit={handlePasswordChange}>
          <AuthPasswordField
            autoComplete="current-password"
            id="current-password"
            label="Current password"
            onChange={(event) => setCurrentPassword(event.target.value)}
            value={currentPassword}
          />
          <AuthPasswordField
            autoComplete="new-password"
            id="new-password"
            label="New password"
            minLength={12}
            onChange={(event) => setNewPassword(event.target.value)}
            value={newPassword}
          />
          <AuthPasswordField
            autoComplete="new-password"
            id="confirm-password"
            label="Confirm new password"
            minLength={12}
            onChange={(event) => setConfirmPassword(event.target.value)}
            value={confirmPassword}
          />
          {passwordMessage && <p className="account-success" role="status">{passwordMessage}</p>}
          {passwordError && <p className="account-error" role="alert">{passwordError}</p>}
          <div className="account-form-actions">
            <button
              className="account-submit account-submit-secondary"
              disabled={passwordSaving}
              type="submit"
            >
              {passwordSaving ? 'Updating…' : 'Update password'} <ArrowRight size={16} />
            </button>
            <button
              className="account-submit account-submit-secondary"
              disabled={passwordSaving}
              onClick={cancelPasswordChange}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      </section>}
    </div>
  )
}

function NotificationsSettings() {
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><Bell size={18} /></span>
        <div>
          <p className="account-kicker">Notifications</p>
          <h2>Email updates</h2>
        </div>
      </div>
      <p className="account-card-copy">
        We use email for essential account messages such as verification and password recovery.
        These service emails are sent only when needed and cannot be disabled here.
      </p>
      <div className="account-notification-note">
        <span className="account-notification-indicator" aria-hidden="true" />
        <div>
          <strong>Essential account emails</strong>
          <p>Used for verification and account security when mail delivery is configured</p>
        </div>
        <span className="account-notification-status">Required</span>
      </div>
      <p className="account-card-copy account-notification-footnote">
        Pawan Digital Studio does not currently send promotional email updates.
        Notification preferences are not configurable yet; no controls are shown until delivery options are backed by the service.
      </p>
    </section>
  )
}

function BusinessSettings() {
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><Building2 size={18} /></span>
        <div>
          <p className="account-kicker">General business settings</p>
          <h2>Public business identity</h2>
        </div>
      </div>
      <p className="account-card-copy">
        These public contact details are currently maintained with the website content.
        Editing them here is unavailable until a protected, persistent business-settings API exists.
      </p>
      <dl className="admin-settings-list">
        <div>
          <dt>Business name</dt>
          <dd>Pawan Digital Studio</dd>
        </div>
        <div>
          <dt>Contact email</dt>
          <dd>{contactDetails.email}</dd>
        </div>
        <div>
          <dt>WhatsApp</dt>
          <dd>Contact link is available in the public Contact section.</dd>
        </div>
        {socialLinks.map((link) => (
          <div key={link.id}>
            <dt>{link.platform}</dt>
            <dd>
              {link.enabled && link.url
                ? <a href={link.url} rel="noreferrer" target="_blank">Open public profile</a>
                : 'Coming soon'}
            </dd>
          </div>
        ))}
      </dl>
      <p className="account-settings-not-configured" role="note">
        Read-only · No unsaved changes or misleading save controls.
      </p>
    </section>
  )
}

function EmailVerificationSettings({
  onResendVerification,
  user,
  verificationBusy,
  verificationError,
  verificationMessage,
}) {
  return (
    <div className="account-settings-stack">
      <section className="account-card">
        <div className="account-card-heading">
          <span className="account-card-icon"><Mail size={18} /></span>
          <div>
            <p className="account-kicker">Email verification</p>
            <h2>Account email</h2>
          </div>
        </div>
        <p className="account-card-copy">
          {user.email} · {user.emailVerified ? 'Verified' : 'Not verified'}
        </p>
        {!user.emailVerified && (
          <button
            className="account-submit account-submit-secondary"
            disabled={verificationBusy}
            onClick={onResendVerification}
            type="button"
          >
            {verificationBusy ? 'Sending…' : 'Resend verification email'}
          </button>
        )}
        {verificationMessage && <p className="account-success" role="status">{verificationMessage}</p>}
        {verificationError && <p className="account-error" role="alert">{verificationError}</p>}
      </section>
      <TwoFactorSecurity />
    </div>
  )
}

function ActiveSessionsSettings() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function revokeOtherSessions() {
    if (!window.confirm('Sign out all other active sessions? This session will remain signed in.')) {
      return
    }

    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await authRequest('/sessions/revoke-others', {
        method: 'POST',
        body: {},
      })
      setMessage(result.message)
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><Smartphone size={18} /></span>
        <div>
          <p className="account-kicker">Security & active sessions</p>
          <h2>Session controls</h2>
        </div>
      </div>
      <p className="account-card-copy">
        Device-level session details are not stored, so this page cannot list devices.
        You can still revoke other sessions; this signed-in session is retained.
      </p>
      {message && <p className="account-success" role="status">{message}</p>}
      {error && <p className="account-error" role="alert">{error}</p>}
      <button
        className="account-submit account-submit-secondary"
        disabled={busy}
        onClick={revokeOtherSessions}
        type="button"
      >
        {busy ? 'Signing out other sessions…' : 'Sign out other sessions'}
      </button>
    </section>
  )
}

function SupportCommunicationSettings() {
  return (
    <div className="account-settings-stack">
      <section className="account-card">
        <div className="account-card-heading">
          <span className="account-card-icon"><MessageCircle size={18} /></span>
          <div>
            <p className="account-kicker">Support & communication</p>
            <h2>Available contact channels</h2>
          </div>
        </div>
        <p className="account-card-copy">
          These are the current public support channels. Channel configuration is not editable in this dashboard.
        </p>
        <dl className="admin-settings-list">
          <div>
            <dt>Email</dt>
            <dd>{contactDetails.email}</dd>
          </div>
          <div>
            <dt>WhatsApp</dt>
            <dd>Contact link is available in the public Contact section.</dd>
          </div>
        </dl>
      </section>
      <section className="account-card">
        <div className="account-card-heading">
          <span className="account-card-icon"><ShieldCheck size={18} /></span>
          <div>
            <p className="account-kicker">Service configuration</p>
            <h2>Backend-managed communication</h2>
          </div>
        </div>
        <p className="account-card-copy">
          Support delivery and call infrastructure are managed by the application backend.
          Credentials and private server configuration are never displayed or editable here.
        </p>
        <p className="account-settings-not-configured" role="note">
          Read-only · Backend configuration changes require a separate, authenticated implementation.
        </p>
      </section>
    </div>
  )
}

function SignInRequired({ section }) {
  return (
    <section className="account-card">
      <div className="account-card-heading">
        <span className="account-card-icon"><ShieldCheck size={18} /></span>
        <div>
          <p className="account-kicker">{section}</p>
          <h2>Sign in to continue</h2>
        </div>
      </div>
      <p className="account-card-copy">
        Sign in to manage your account {section.toLowerCase()} settings.
      </p>
      <a className="account-submit" href="/account">
        Go to login <ArrowRight size={16} />
      </a>
    </section>
  )
}

export function AccountSettings({ adminMode = false }) {
  const {
    changePassword,
    loading,
    sessionError,
    signIn,
    signInWithGoogle,
    signOut,
    updateProfile,
    updateThemePreference,
    user,
  } = useSession()
  const { preference, storageError } = useTheme()
  const [activeSection, setActiveSection] = useState(() => readSettingsSection(adminMode))
  const [loginEmail, setLoginEmail] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginMessage, setLoginMessage] = useState('')
  const [themeError, setThemeError] = useState('')
  const [themeMessage, setThemeMessage] = useState('')
  const [themeSaving, setThemeSaving] = useState(false)
  const [signInBusy, setSignInBusy] = useState(false)
  const [signOutError, setSignOutError] = useState('')
  const [signOutBusy, setSignOutBusy] = useState(false)
  const [verificationMessage, setVerificationMessage] = useState('')
  const [verificationError, setVerificationError] = useState('')
  const [verificationBusy, setVerificationBusy] = useState(false)

  useEffect(() => {
    function syncSectionFromLocation() {
      setActiveSection(readSettingsSection(adminMode))
    }

    window.addEventListener('popstate', syncSectionFromLocation)
    return () => window.removeEventListener('popstate', syncSectionFromLocation)
  }, [adminMode])

  function navigateToSection(section, { replace = false } = {}) {
    setActiveSection(section)
    const nextUrl = adminMode
      ? adminSettingsSectionUrl(window.location.href, section)
      : settingsSectionUrl(window.location.href, section)
    if (nextUrl === `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      return
    }
    const historyMethod = replace ? 'replaceState' : 'pushState'
    window.history[historyMethod]({ settingsSection: section }, '', nextUrl)
  }

  async function handleSignIn(event) {
    event.preventDefault()
    if (signInBusy) return
    setLoginError('')
    setLoginMessage('')
    setSignInBusy(true)
    try {
      const result = await signIn({ email: loginEmail, password: loginPassword })
      setLoginPassword('')
      if (result.requiresTwoFactor) {
        window.location.assign('/verify-2fa')
        return
      }
      setLoginMessage('You are signed in. Your account theme preference has been synchronized.')
    } catch (error) {
      setLoginError(error.message)
    } finally {
      setSignInBusy(false)
    }
  }

  async function handleGoogleSignIn(credential) {
    if (signInBusy) return
    setLoginError('')
    setLoginMessage('')
    setSignInBusy(true)
    try {
      const result = await signInWithGoogle(credential)
      if (result.requiresTwoFactor) {
        window.location.assign('/verify-2fa')
        return
      }
      setLoginMessage('You are signed in with Google.')
    } catch (error) {
      setLoginError(error.message)
    } finally {
      setSignInBusy(false)
    }
  }

  async function handleThemeChange(nextPreference) {
    setThemeError('')
    setThemeMessage('')
    setThemeSaving(true)
    try {
      await updateThemePreference(nextPreference)
      setThemeMessage('Your appearance preference has been updated.')
    } catch (error) {
      setThemeError(`${error.message} Your previous preference has been restored.`)
    } finally {
      setThemeSaving(false)
    }
  }

  async function handleSignOut() {
    if (signOutBusy) return
    setSignOutError('')
    setSignOutBusy(true)
    try {
      await signOut()
      setLoginMessage('You have been signed out.')
      navigateToSection(adminMode ? 'admin-profile' : 'profile')
    } catch (error) {
      setSignOutError(error.message)
    } finally {
      setSignOutBusy(false)
    }
  }

  async function handleResendVerification() {
    if (verificationBusy) return
    setVerificationError('')
    setVerificationMessage('')
    setVerificationBusy(true)
    try {
      const result = await authRequest('/resend-verification', {
        method: 'POST',
        body: {},
      })
      setVerificationMessage(result.message)
    } catch (error) {
      setVerificationError(error.message)
    } finally {
      setVerificationBusy(false)
    }
  }

  async function handlePasswordChange(passwords) {
    if (adminMode) {
      const result = await changePassword(passwords)
      navigateToSection('account-security', { replace: true })
      return result
    }

    return changePasswordAndNavigate(
      changePassword,
      passwords,
      navigateToSection,
    )
  }

  function getActiveSection() {
    if (adminMode && activeSection === 'general') {
      return <BusinessSettings />
    }

    if (activeSection === 'profile' || activeSection === 'admin-profile') {
      return user ? (
        <ProfileCard
          onResendVerification={handleResendVerification}
          onSignOut={handleSignOut}
          signOutBusy={signOutBusy}
          signOutError={signOutError}
          loginMessage={loginMessage}
          updateProfile={updateProfile}
          user={user}
          verificationBusy={verificationBusy}
          verificationError={verificationError}
          verificationMessage={verificationMessage}
        />
      ) : (
        <SignInPanel
          email={loginEmail}
          error={loginError}
          message={loginMessage}
          onEmailChange={(event) => setLoginEmail(event.target.value)}
          onPasswordChange={(event) => setLoginPassword(event.target.value)}
          onSubmit={handleSignIn}
          password={loginPassword}
          sessionError={sessionError}
          busy={loading}
          signInBusy={signInBusy}
          onGoogleCredential={handleGoogleSignIn}
        />
      )
    }

    if (activeSection === 'security' || activeSection === 'account-security') {
      return user
        ? (
          <SecuritySettings
            onPasswordChange={handlePasswordChange}
            showTwoFactor={!adminMode}
          />
        )
        : <SignInRequired section="Security" />
    }

    if (adminMode && activeSection === 'email-2fa') {
      return user
        ? (
          <EmailVerificationSettings
            onResendVerification={handleResendVerification}
            user={user}
            verificationBusy={verificationBusy}
            verificationError={verificationError}
            verificationMessage={verificationMessage}
          />
        )
        : <SignInRequired section="Email and two-factor" />
    }

    if (adminMode && activeSection === 'sessions') {
      return user ? <ActiveSessionsSettings /> : <SignInRequired section="Sessions" />
    }

    if (adminMode && activeSection === 'support') {
      return <SupportCommunicationSettings />
    }

    if (activeSection === 'notifications') {
      return <NotificationsSettings />
    }

    return (
      <ThemeSelector
        error={themeError}
        onChange={handleThemeChange}
        preference={preference}
        storageError={storageError}
        saving={themeSaving}
        message={themeMessage}
      />
    )
  }

  return (
    <section className={`account-page section-pad${adminMode ? ' admin-settings-page' : ''}${!adminMode && !user ? ' account-guest-shell' : ''}`}>
      <div className="shell account-shell">
        <div className="account-page-heading">
          <p className="account-kicker">
            {adminMode
              ? 'Studio administration'
              : user ? 'Your Pawan Digital Studio account' : 'Your account'}
          </p>
          <h1>{user ? 'Settings' : 'Welcome back'}</h1>
          <p>
            {adminMode
              ? 'Manage this administrator account and review which studio settings are available here.'
              : user
              ? 'Manage your profile, security, notifications, and appearance.'
              : 'Log in to manage your profile and account preferences.'}
          </p>
        </div>

        {loading ? (
          <div className="account-loading" role="status">Checking your account…</div>
        ) : adminMode && user && !['admin', 'owner'].includes(user.role) ? (
          <section className="account-card">
            <div className="account-card-heading">
              <span className="account-card-icon"><ShieldCheck size={18} /></span>
              <div>
                <p className="account-kicker">Studio administration</p>
                <h2>Administrator access only</h2>
              </div>
            </div>
            <p className="account-card-copy">
              This settings area is restricted to admin and owner accounts.
            </p>
          </section>
        ) : (
          <div className={`account-settings-layout${!user && !adminMode ? ' account-login-layout' : ''}`}>
            <nav className="account-settings-nav" aria-label="Settings sections">
              <p className="account-settings-nav-title">Settings</p>
              {(adminMode ? adminSettingsGroups : settingsGroups).map(({ label, sections }) => (
                <div className="account-settings-nav-group" key={label}>
                  <p>{label}</p>
                  {sections.map(({ id, label: sectionLabel, Icon }) => (
                    <button
                      aria-current={activeSection === id ? 'page' : undefined}
                      className={activeSection === id ? 'is-active' : ''}
                      key={id}
                      onClick={() => navigateToSection(id)}
                      type="button"
                    >
                      <Icon size={17} aria-hidden="true" />
                      {sectionLabel}
                    </button>
                  ))}
                </div>
              ))}
            </nav>
            <div className="account-settings-content">
              {activeSection === 'notifications' && !user
                ? <SignInRequired section="Notifications" />
                : getActiveSection()}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
