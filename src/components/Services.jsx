import { ArrowUpRight } from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { services } from '../data/services.js'
import { Reveal } from './Reveal.jsx'

function ServiceCard({ service, index }) {
  const reduceMotion = useReducedMotion()
  const Icon = service.icon

  return (
    <Reveal className="service-card-wrap" delay={index * 0.07}>
      <motion.article
        className="service-card"
        whileHover={
          reduceMotion
            ? undefined
            : { y: -7, rotateX: 1.5, rotateY: -1.5 }
        }
        transition={{ duration: 0.22, ease: 'easeOut' }}
      >
        <div className="service-topline">
          <span className="service-number">{service.number}</span>
          <span className="service-icon">
            <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
          </span>
        </div>
        <h3>{service.title}</h3>
        <p className="service-description">{service.description}</p>
        <div className="service-deliverables">
          <span className="service-deliverables-label">KEY DELIVERABLES</span>
          <ul>
            {service.deliverables.map((deliverable) => (
              <li key={deliverable}>{deliverable}</li>
            ))}
          </ul>
        </div>
        <a
          className="service-cta"
          href={`/?service=${service.id}#contact`}
          aria-label={`Discuss this service: ${service.title}`}
        >
          Discuss This Service <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      </motion.article>
    </Reveal>
  )
}

export function Services() {
  return (
    <section className="services-section section-pad" id="services">
      <div className="shell">
        <Reveal className="section-heading-row">
          <div>
            <p className="eyebrow"><span>02</span> What we can do together</p>
            <h2>Digital, made to move<br />your business forward.</h2>
          </div>
          <p className="section-aside">
            Thoughtful design and dependable development, shaped around the
            needs of your business and the next step you want to take.
          </p>
        </Reveal>
        <div className="service-grid">
          {services.map((service, index) => (
            <ServiceCard key={service.id} service={service} index={index} />
          ))}
        </div>
      </div>
    </section>
  )
}
