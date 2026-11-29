import { useState } from 'react'
import {
  ArrowUpRight,
  CheckCircle2,
  Mail,
  MessageCircle,
} from 'lucide-react'
import { contactDetails } from '../data/contact.js'
import { getSocialLink } from '../data/socialLinks.js'
import { services } from '../data/services.js'
import { Reveal } from './Reveal.jsx'
import { SocialLinks } from './SocialLinks.jsx'

const whatsappUrl = getSocialLink('whatsapp')?.url

export function Contact() {
  const [draftPrepared, setDraftPrepared] = useState(false)
  const [selectedServiceId, setSelectedServiceId] = useState(() => {
    const requestedService = new URLSearchParams(window.location.search).get('service')
    return services.some((service) => service.id === requestedService)
      ? requestedService
      : ''
  })

  function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    if (!form.reportValidity()) {
      return
    }

    const formData = new FormData(form)
    const fullName = formData.get('fullName')
    const email = formData.get('email')
    const phone = formData.get('phone')
    const businessName = formData.get('businessName')
    const websiteTypeId = formData.get('websiteType')
    const selectedService = services.find((service) => service.id === websiteTypeId)
    const websiteType =
      selectedService?.title ||
      (websiteTypeId === 'other' ? 'Other / not listed' : 'Not sure yet')
    const budget = formData.get('budget')
    const projectDetails = formData.get('projectDetails')
    const subject = encodeURIComponent(`Project enquiry from ${fullName}`)
    const body = encodeURIComponent(
      `Full name: ${fullName}\nEmail address: ${email}\nPhone number: ${phone}\nBusiness name: ${businessName}\nWebsite type: ${websiteType}\nProject budget: ${budget}\n\nProject details:\n${projectDetails}`,
    )

    setDraftPrepared(false)
    window.location.href = `mailto:${contactDetails.email}?subject=${subject}&body=${body}`
    setDraftPrepared(true)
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
          <form className="contact-form" onSubmit={handleSubmit}>
            <div className="form-heading">
              <span>PROJECT ENQUIRY</span>
              <span>LET’S START A CONVERSATION</span>
            </div>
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
                  inputMode="tel"
                  pattern="[+]?[0-9]{7,15}"
                  maxLength={16}
                  title="Enter 7 to 15 digits, optionally prefixed with a plus sign."
                  required
                />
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
              <option>Under ₹25,000</option>
              <option>₹25,000–₹50,000</option>
              <option>₹50,000–₹1,00,000</option>
              <option>₹1,00,000+</option>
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
            <button className="button button-primary form-submit" type="submit">
              Prepare enquiry email <ArrowUpRight size={16} />
            </button>
            {draftPrepared && (
              <p className="form-feedback" role="status">
                <CheckCircle2 size={15} />
                If your email app opened, review and send the draft to deliver
                your enquiry. This website has not received or stored your details.
              </p>
            )}
            <p className="form-note">
              No contact backend is connected. This form prepares an email
              draft; your enquiry is sent only if you review and send it from
              your email app.
            </p>
          </form>
        </Reveal>
      </div>
    </section>
  )
}
