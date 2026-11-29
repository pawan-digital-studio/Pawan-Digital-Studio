import {
  ArrowUpRight,
  Check,
  Code2,
  Compass,
  LayoutTemplate,
  Rocket,
  ScanSearch,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { Reveal } from './Reveal.jsx'

const steps = [
  {
    number: '01',
    icon: Compass,
    title: 'Discovery',
    text: 'Understand your requirements, business goals, audience, and what the website needs to do.',
  },
  {
    number: '02',
    icon: ScanSearch,
    title: 'Planning',
    text: 'Plan the website structure, content priorities, and design direction before build begins.',
  },
  {
    number: '03',
    icon: LayoutTemplate,
    title: 'Design',
    text: 'Create a modern user interface and experience shaped around your brand and visitors.',
  },
  {
    number: '04',
    icon: Code2,
    title: 'Development',
    text: 'Build the complete website with responsive layouts and carefully structured code.',
  },
  {
    number: '05',
    icon: Check,
    title: 'Testing',
    text: 'Review functionality, responsiveness, and performance across key screens and devices.',
  },
  {
    number: '06',
    icon: Rocket,
    title: 'Launch',
    text: 'Prepare deployment, coordinate the go-live, and confirm the website is ready to share.',
  },
]

function ProcessStep({ step, index }) {
  const reduceMotion = useReducedMotion()
  const Icon = step.icon

  return (
    <Reveal className="process-step-wrap" delay={index * 0.055}>
      <motion.article
        className="process-step"
        whileHover={reduceMotion ? undefined : { x: 4 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
      >
        <span className="process-icon">
          <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <div className="process-copy">
          <span className="process-number">STEP {step.number}</span>
          <h3>{step.title}</h3>
          <p>{step.text}</p>
        </div>
        <ArrowUpRight className="process-arrow" size={17} aria-hidden="true" />
      </motion.article>
    </Reveal>
  )
}

export function Process() {
  return (
    <section className="process-section section-pad" id="process">
      <div className="shell">
        <Reveal className="section-heading-row process-heading">
          <div>
            <p className="eyebrow"><span>04</span> Our working process</p>
            <h2>From first conversation<br />to <span>launch day.</span></h2>
          </div>
          <p className="section-aside">
            A clear, collaborative path keeps the project focused and makes
            every next step easy to understand.
          </p>
        </Reveal>
        <div className="process-list" aria-label="Six steps in our website process">
          {steps.map((step, index) => (
            <ProcessStep key={step.number} step={step} index={index} />
          ))}
        </div>
      </div>
    </section>
  )
}
