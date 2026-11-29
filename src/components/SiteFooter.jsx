import { ArrowUp, ArrowUpRight, Mail, MessageCircle } from 'lucide-react'
import { contactDetails } from '../data/contact.js'
import { getSocialLink } from '../data/socialLinks.js'
import { services } from '../data/services.js'
import { SocialLinks } from './SocialLinks.jsx'

const currentYear = new Date().getFullYear()
const whatsappUrl = getSocialLink('whatsapp')?.url

const quickLinks = [
  { href: '#top', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#services', label: 'Services' },
  { href: '#work', label: 'Selected work' },
  { href: '#process', label: 'Our process' },
  { href: '#testimonials', label: 'Testimonials' },
  { href: '#faq', label: 'FAQs' },
  { href: '#contact', label: 'Contact' },
]

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="shell footer-main">
        <div className="footer-intro">
          <a className="brand footer-brand" href="#top">
            <span className="brand-mark" aria-hidden="true">P</span>
            <span className="brand-name">
              Pawan Digital Studio
              <span>We Build Your Digital Presence.</span>
            </span>
          </a>
          <p>
            Independent web design and development for businesses looking
            for a thoughtful, professional presence online.
          </p>
        </div>

        <div className="footer-columns">
          <div className="footer-column">
            <h2>Explore</h2>
            <nav aria-label="Footer quick navigation">
              {quickLinks.map((link) => (
                <a key={link.href} href={link.href}>{link.label}</a>
              ))}
            </nav>
          </div>

          <div className="footer-column">
            <h2>Services</h2>
            <nav aria-label="Footer services">
              {services.map((service) => (
                <a
                  key={service.id}
                  href={`/?service=${service.id}#contact`}
                >
                  {service.title}
                </a>
              ))}
            </nav>
          </div>

          <div className="footer-column">
            <h2>Follow</h2>
            <SocialLinks className="footer-social-links" />
          </div>

          <div className="footer-column footer-contact">
            <h2>Contact</h2>
            <a href={`mailto:${contactDetails.email}`}>
              <Mail size={14} aria-hidden="true" />
              <span>{contactDetails.email}</span>
            </a>
            {whatsappUrl ? (
              <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={14} aria-hidden="true" />
                <span>WhatsApp</span>
                <ArrowUpRight size={12} aria-hidden="true" />
              </a>
            ) : (
              <span className="footer-contact-placeholder">
                WhatsApp details coming soon
              </span>
            )}
          </div>
        </div>
      </div>
      <div className="shell footer-bottom">
        <span>© {currentYear} Pawan Digital Studio</span>
        <span>Designed &amp; Developed by Pawan Yadav</span>
        <a className="footer-top" href="#top">
          Back to top <ArrowUp size={15} />
        </a>
      </div>
    </footer>
  )
}
