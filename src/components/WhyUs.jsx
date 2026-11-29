import {
  ArrowUpRight,
  Code2,
  MessageCircle,
  MonitorSmartphone,
  PanelsTopLeft,
  Wallet,
  Wrench,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Reveal } from './Reveal.jsx'

const reasons = [
  {
    number: '01',
    icon: PanelsTopLeft,
    title: 'Modern and Premium Website Design',
    description:
      'Thoughtful visual direction, refined typography, and details shaped around your business.',
  },
  {
    number: '02',
    icon: MonitorSmartphone,
    title: 'Fully Responsive Websites',
    description:
      'Layouts designed to adapt comfortably across phones, tablets, and desktop screens.',
  },
  {
    number: '03',
    icon: Code2,
    title: 'Fast Performance and Clean Code',
    description:
      'Performance-aware development and well-structured code without unnecessary complexity.',
  },
  {
    number: '04',
    icon: Wallet,
    title: 'Affordable Pricing',
    description:
      'Scope-based conversations and clear pricing, discussed before work begins.',
  },
  {
    number: '05',
    icon: MessageCircle,
    title: 'Client-Focused Approach',
    description:
      'Direct collaboration, clear updates, and decisions guided by your goals and feedback.',
  },
  {
    number: '06',
    icon: Wrench,
    title: 'Reliable Support and Maintenance',
    description:
      'Support options for updates, fixes, and ongoing care as your website evolves.',
  },
]

function ReasonCard({ reason, index }) {
  const reduceMotion = useReducedMotion()
  const Icon = reason.icon

  return (
    <Reveal className="why-card-wrap" delay={index * 0.06}>
      <motion.article
        className="why-card"
        whileHover={reduceMotion ? undefined : { y: -5, scale: 1.01 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <div className="why-card-topline">
          <span>{reason.number} / WHY US</span>
          <span className="why-card-icon">
            <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
          </span>
        </div>
        <h3>{reason.title}</h3>
        <p>{reason.description}</p>
        <ArrowUpRight className="why-card-arrow" size={16} aria-hidden="true" />
      </motion.article>
    </Reveal>
  )
}

export function WhyUs() {
  return (
    <section className="why-section section-pad" id="why-us">
      <div className="shell">
        <Reveal className="section-heading-row why-heading">
          <div>
            <p className="eyebrow"><span>05</span> Why choose us</p>
            <h2>Good work, built<br />around <span>your goals.</span></h2>
          </div>
          <p className="section-aside">
            Thoughtful design and dependable development, with a personal,
            considered approach from the first conversation onward.
          </p>
        </Reveal>
        <div className="why-grid">
          {reasons.map((reason, index) => (
            <ReasonCard key={reason.number} reason={reason} index={index} />
          ))}
        </div>
      </div>
    </section>
  )
}
