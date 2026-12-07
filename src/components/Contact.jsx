import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  LoaderCircle,
  Mail,
  MessageCircle,
} from 'lucide-react'
import { contactDetails } from '../data/contact.js'
import { services } from '../data/services.js'
import {
  getIndianMobileValidationError,
  normalizeIndianMobile,
} from '../../shared/indianMobile.js'
import { Reveal } from './Reveal.jsx'
import { SocialLinks } from './SocialLinks.jsx'
import { trackContactSuccess, trackWhatsAppClick } from '../utils/analytics.js'

const whatsappUrl = contactDetails.whatsappUrl
const apiOrigin = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '')
const enquiryUrl = `${apiOrigin}/api/enquiries`
const verificationUrl = `${enquiryUrl}/verify-email`
const resendUrl = `${enquiryUrl}/resend-otp`

function formatCountdown(seconds) {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0')
  const remainder = (seconds % 60).toString().padStart(2, '0')
  return `${minutes}:${remainder}`
}

export function Contact() {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [submissionSuccess, setSubmissionSuccess] = useState('')
  const [submissionError, setSubmissionError] = useState('')
  const [verificationChallenge, setVerificationChallenge] = useState(null)
  const [verificationCode, setVerificationCode] = useState('')
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [phoneTouched, setPhoneTouched] = useState(false)
  const [resendSeconds, setResendSeconds] = useState(0)
  const formRef = useRef(null)
  const phoneInputRef = useRef(null)
  const submissionInProgress = useRef(false)
  const verificationInProgress = useRef(false)
  const resendInProgress = useRef(false)
  const [selectedServiceId, setSelectedServiceId] = useState(() => {
    const requestedService = new URLSearchParams(window.location.search).get('service')
    return services.some((service) => service.id === requestedService)
      ? requestedService
      : ''
  })

  useEffect(() => {
    if (!verificationChallenge || resendSeconds <= 0) return undefined

    const timer = window.setTimeout(() => {
      setResendSeconds((seconds) => Math.max(0, seconds - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [verificationChallenge, resendSeconds])

  async function readResponse(response) {
    try {
      return await response.json()
    } catch {
      throw new Error('The enquiry service returned an unexpected response. Please try again.')
    }
  }

  async function handleInitialSubmit(form) {
    if (submissionInProgress.current || !form.reportValidity()) return

    submissionInProgress.current = true
    setIsSubmitting(true)
    setSubmissionSuccess('')
    setSubmissionError('')
    const formData = new FormData(form)
    const websiteTypeId = formData.get('websiteType')
    const selectedService = services.find((service) => service.id === websiteTypeId)
    const websiteType =
      selectedService?.title ||
      (websiteTypeId === 'other' ? 'Other / not listed' : 'Not sure yet')
    const enquiry = {
      fullName: formData.get('fullName'),
      email: formData.get('email'),
      phone: formData.get('phone'),
      businessName: formData.get('businessName'),
      websiteType,
      budget: formData.get('budget'),
      projectDetails: formData.get('projectDetails'),
    }

    try {
      let response
      try {
        response = await fetch(enquiryUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(enquiry),
        })
      } catch {
        throw new Error('We could not connect to the enquiry service. Check your connection and try again.')
      }

      const result = await readResponse(response)
      if (!response.ok) {
        if (typeof result?.enquiryId === 'string') {
          setVerificationChallenge({
            enquiryId: result.enquiryId,
            email: enquiry.email,
            deliveryStatus: 'failed',
          })
          setResendSeconds(Number.isInteger(result.retryAfterSeconds)
            ? Math.max(0, result.retryAfterSeconds)
            : 0)
          setVerificationCode('')
        }
        throw new Error(result?.error || 'We could not submit your enquiry. Please try again.')
      }
      if (typeof result?.enquiryId !== 'string' || typeof result?.message !== 'string') {
        throw new Error('The enquiry service returned an unexpected response. Please try again.')
      }

      setVerificationChallenge({
        enquiryId: result.enquiryId,
        email: enquiry.email,
        deliveryStatus: 'sent',
      })
      setResendSeconds(Number.isInteger(result.resendAfterSeconds)
        ? Math.max(0, result.resendAfterSeconds)
        : 0)
      setVerificationCode('')
      setSubmissionSuccess(result.message)
    } catch (error) {
      setSubmissionError(error.message)
    } finally {
      submissionInProgress.current = false
      setIsSubmitting(false)
    }
  }

  async function handleVerify(event) {
    event.preventDefault()
    const form = event.currentTarget
    if (
      verificationInProgress.current ||
      !verificationChallenge ||
      !form.reportValidity()
    ) return

    verificationInProgress.current = true
    setIsVerifying(true)
    setSubmissionSuccess('')
    setSubmissionError('')

    try {
      let response
      try {
        response = await fetch(verificationUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            enquiryId: verificationChallenge.enquiryId,
            otp: verificationCode,
          }),
        })
      } catch {
        throw new Error('We could not connect to the verification service. Check your connection and try again.')
      }

      const result = await readResponse(response)
      if (!response.ok) {
        throw new Error(result?.error || 'We could not verify your email. Please try again.')
      }
      if (result?.emailVerified !== true || typeof result?.notificationSent !== 'boolean') {
        throw new Error('The verification service returned an unexpected response. Please try again.')
      }

      formRef.current?.reset()
      setSelectedServiceId('')
      setPhone('')
      setPhoneError('')
      setPhoneTouched(false)
      setVerificationChallenge(null)
      setVerificationCode('')
      setResendSeconds(0)
      if (result.notificationSent) {
        trackContactSuccess()
        setSubmissionSuccess(result.message)
      } else {
        setSubmissionError(result.message)
      }
    } catch (error) {
      setSubmissionError(error.message)
    } finally {
      verificationInProgress.current = false
      setIsVerifying(false)
    }
  }

  async function handleResend() {
    if (
      resendInProgress.current ||
      isResending ||
      !verificationChallenge ||
      resendSeconds > 0
    ) return

    resendInProgress.current = true
    setIsResending(true)
    setSubmissionSuccess('')
    setSubmissionError('')

    try {
      let response
      try {
        response = await fetch(resendUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enquiryId: verificationChallenge.enquiryId }),
        })
      } catch {
        throw new Error('We could not connect to the verification service. Check your connection and try again.')
      }

      const result = await readResponse(response)
      if (Number.isInteger(result?.retryAfterSeconds)) {
        setResendSeconds(Math.max(0, result.retryAfterSeconds))
      }
      if (!response.ok) {
        if (typeof result?.enquiryId === 'string') {
          setVerificationChallenge((current) => current
            ? { ...current, deliveryStatus: 'failed' }
            : current)
        }
        throw new Error(result?.error || 'We could not resend the code. Please try again.')
      }

      if (typeof result?.message !== 'string') {
        throw new Error('The verification service returned an unexpected response. Please try again.')
      }
      setResendSeconds(Number.isInteger(result.resendAfterSeconds)
        ? Math.max(0, result.resendAfterSeconds)
        : 60)
      setVerificationCode('')
      setVerificationChallenge((current) => current
        ? { ...current, deliveryStatus: 'pending' }
        : current)
      setSubmissionSuccess(result.message)
    } catch (error) {
      setSubmissionError(error.message)
    } finally {
      resendInProgress.current = false
      setIsResending(false)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (verificationChallenge) {
      return handleVerify(event)
    }

    setPhoneTouched(true)
    const validationError = getIndianMobileValidationError(phone)
    if (validationError) {
      setPhoneError(validationError)
      phoneInputRef.current?.focus()
      return
    }
    setPhoneError('')

    return handleInitialSubmit(event.currentTarget)
  }

  function handlePhoneChange(event) {
    const nextPhone = normalizeIndianMobile(event.currentTarget.value)
    setPhone(nextPhone)
    if (phoneTouched) {
      setPhoneError(getIndianMobileValidationError(nextPhone))
    }
  }

  function handlePhonePaste(event) {
    event.preventDefault()
    const input = event.currentTarget
    const start = input.selectionStart ?? phone.length
    const end = input.selectionEnd ?? phone.length
    const pastedPhone = normalizeIndianMobile(event.clipboardData.getData('text'))
    const nextPhone = `${phone.slice(0, start)}${pastedPhone}${phone.slice(end)}`.slice(0, 10)
    setPhone(nextPhone)
    if (phoneTouched) {
      setPhoneError(getIndianMobileValidationError(nextPhone))
    }
  }

  return (
    <section className="contact-section section-pad" id="contact">
      <div className="contact-glow" aria-hidden="true" />
      <div className="shell contact-layout">
        <Reveal className="contact-copy">
          <p className="eyebrow"><span>06</span> Your next step starts here</p>
          <h2>
            Let’s Build<br />
            <span>Something Amazing</span><br />
            Together.
          </h2>
          <p className="contact-lede">
            Tell us what you’re planning. Share a little about your business
            and goals, and we’ll start with a thoughtful conversation about
            the right next step.
          </p>
          <a className="contact-email" href={`mailto:${contactDetails.email}`}>
            <Mail size={17} /> {contactDetails.email} <ArrowUpRight size={15} />
          </a>
          {whatsappUrl && (
            <a
              className="whatsapp-link"
              href={whatsappUrl}
              aria-label="Start a WhatsApp conversation in a new tab"
              onClick={() => trackWhatsAppClick('contact')}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="whatsapp-icon"><MessageCircle size={17} /></span>
              Start a WhatsApp conversation <ArrowUpRight size={14} />
            </a>
          )}
          <div className="contact-socials">
            <span>FOLLOW ALONG</span>
            <SocialLinks />
          </div>
        </Reveal>

        <Reveal className="contact-form-wrap" delay={0.1}>
          <form
            ref={formRef}
            className="contact-form"
            onSubmit={handleSubmit}
            aria-busy={isSubmitting || isVerifying || isResending}
          >
            <div className="form-heading">
              <span>PROJECT ENQUIRY</span>
              <span>LET’S START A CONVERSATION</span>
            </div>
            {!verificationChallenge ? (
              <>
                <label htmlFor="contact-full-name">Full Name</label>
                <input
                  id="contact-full-name"
                  name="fullName"
                  autoComplete="name"
                  minLength={2}
                  maxLength={100}
                  required
                />
                <div className="form-row">
                  <div>
                    <label htmlFor="contact-email">Email Address</label>
                    <input
                      id="contact-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      maxLength={254}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-phone">Phone Number</label>
                    <input
                      id="contact-phone"
                      name="phone"
                      type="tel"
                      autoComplete="tel"
                      inputMode="numeric"
                      pattern="[6-9][0-9]{9}"
                      maxLength={10}
                      title="Enter 10 digits starting with 6, 7, 8, or 9."
                      ref={phoneInputRef}
                      value={phone}
                      onChange={handlePhoneChange}
                      onPaste={handlePhonePaste}
                      onBlur={() => {
                        setPhoneTouched(true)
                        setPhoneError(getIndianMobileValidationError(phone))
                      }}
                      aria-invalid={Boolean(phoneError)}
                      aria-describedby={phoneError ? 'contact-phone-error' : undefined}
                      required
                    />
                    {phoneError && (
                      <p id="contact-phone-error" className="phone-validation-error" role="alert">
                        {phoneError}
                      </p>
                    )}
                  </div>
                </div>
                <label htmlFor="contact-business-name">Business Name</label>
                <input
                  id="contact-business-name"
                  name="businessName"
                  autoComplete="organization"
                  minLength={2}
                  maxLength={120}
                  required
                />
                <label htmlFor="contact-website-type">Website Type</label>
                <select
                  id="contact-website-type"
                  name="websiteType"
                  value={selectedServiceId}
                  onChange={(event) => setSelectedServiceId(event.target.value)}
                  required
                >
                  <option value="" disabled>Select a website type</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.title}
                    </option>
                  ))}
                  <option value="other">Other / not listed</option>
                  <option value="unsure">Not sure yet</option>
                </select>
                <label htmlFor="contact-budget">Project Budget</label>
                <select id="contact-budget" name="budget" required defaultValue="">
                  <option value="" disabled>Select a budget range</option>
                  <option>Under ₹5,000</option>
                  <option>₹5,000–₹15,000</option>
                  <option>₹15,000–₹25,000</option>
                  <option>₹25,000–₹50,000</option>
                  <option>₹50,000+</option>
                  <option>I’d like to discuss this</option>
                </select>
                <label htmlFor="contact-project-details">Project Details</label>
                <textarea
                  id="contact-project-details"
                  name="projectDetails"
                  rows="4"
                  minLength={10}
                  maxLength={3000}
                  placeholder="What are you building, and what would you like the website to do?"
                  required
                />
              </>
            ) : (
              <>
                <p className="contact-otp-copy">
                  {verificationChallenge.deliveryStatus === 'failed'
                    ? <>Your enquiry was saved, but we couldn’t send a verification code to <strong>{verificationChallenge.email}</strong>. Request a new code below before verifying.</>
                    : verificationChallenge.deliveryStatus === 'pending'
                      ? <>If the enquiry is eligible, a new code may have been sent to <strong>{verificationChallenge.email}</strong>. Check your email before trying to verify.</>
                      : <>Enter the six-digit code sent to <strong>{verificationChallenge.email}</strong>. The code expires in five minutes.</>}
                </p>
                <label htmlFor="contact-email-otp">Email verification code</label>
                <input
                  id="contact-email-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={verificationCode}
                  onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  aria-label="Six-digit email verification code"
                  required
                />
              </>
            )}
            <button
              aria-busy={isSubmitting || isVerifying}
              className="button button-primary form-submit"
              disabled={isSubmitting || isVerifying || isResending}
              type="submit"
            >
              {verificationChallenge
                ? (isVerifying ? 'Verifying email…' : 'Verify email')
                : (isSubmitting ? 'Sending enquiry…' : 'Send project enquiry')}
              {isSubmitting || isVerifying
                ? <LoaderCircle className="form-spinner" size={16} />
                : <ArrowUpRight size={16} />}
            </button>
            {verificationChallenge && (
              <button
                className="form-resend"
                disabled={isResending || isVerifying || resendSeconds > 0}
                onClick={handleResend}
                type="button"
              >
                {isResending
                  ? 'Sending a new code…'
                  : resendSeconds > 0
                    ? `Resend code in ${formatCountdown(resendSeconds)}`
                    : 'Resend verification code'}
              </button>
            )}
            {submissionSuccess && (
              <p className="form-feedback" role="status">
                <CheckCircle2 size={15} />
                {submissionSuccess}
              </p>
            )}
            {submissionError && (
              <p className="form-feedback form-feedback-error" role="alert">
                {submissionError}
              </p>
            )}
            <p className="form-note">
              {verificationChallenge
                ? 'Your enquiry is shared with the studio only after your email is verified.'
                : 'Your enquiry will be submitted to Pawan Digital Studio for review.'}
            </p>
          </form>
        </Reveal>
      </div>
    </section>
  )
}
