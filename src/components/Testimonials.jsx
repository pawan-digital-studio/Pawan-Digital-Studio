import { Quote } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Reveal } from './Reveal.jsx'

const testimonialPlaceholders = [
  {
    id: 'sample-one',
    client: '[Client name]',
    business: '[Business name]',
    prompt: 'Add an approved client quote about their website project here.',
  },
  {
    id: 'sample-two',
    client: '[Client name]',
    business: '[Business name]',
    prompt: 'Add an approved client quote about the project experience here.',
  },
  {
    id: 'sample-three',
    client: '[Client name]',
    business: '[Business name]',
    prompt: 'Add an approved client quote about the finished website here.',
  },
]

function TestimonialCard({ testimonial, index }) {
  const reduceMotion = useReducedMotion()

  return (
    <Reveal className="testimonial-card-wrap" delay={index * 0.07}>
      <motion.article
        className="testimonial-card"
        aria-label="Sample testimonial placeholder, not a real client review"
        whileHover={reduceMotion ? undefined : { y: -5 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div className="testimonial-card-top">
          <Quote size={21} strokeWidth={1.5} aria-hidden="true" />
          <span>Sample content · not a real review</span>
        </div>
        <blockquote>
          <p>{testimonial.prompt}</p>
        </blockquote>
        <div className="testimonial-attribution">
          <span className="testimonial-avatar" aria-hidden="true">S</span>
          <div>
            <p>{testimonial.client}</p>
            <span>{testimonial.business}</span>
          </div>
        </div>
        <span className="testimonial-placeholder-label">PLACEHOLDER</span>
      </motion.article>
    </Reveal>
  )
}

export function Testimonials() {
  return (
    <section className="testimonials-section section-pad" id="testimonials">
      <div className="shell">
        <Reveal className="section-heading-row testimonials-heading">
          <div>
            <p className="eyebrow">Client testimonials</p>
            <h2>Good work is built<br />together.</h2>
          </div>
          <p className="section-aside">
            These sample cards are placeholders only—not client endorsements.
            Replace them with approved feedback when real testimonials are available.
          </p>
        </Reveal>
        <div className="testimonial-grid">
          {testimonialPlaceholders.map((testimonial, index) => (
            <TestimonialCard
              key={testimonial.id}
              testimonial={testimonial}
              index={index}
            />
          ))}
        </div>
      </div>
    </section>
  )
}
