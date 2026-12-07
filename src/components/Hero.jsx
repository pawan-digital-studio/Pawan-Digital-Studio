import { ArrowDown, ArrowUpRight, MoveUpRight } from 'lucide-react'
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion'
import { Reveal } from './Reveal.jsx'
import { trackMainCtaClick } from '../utils/analytics.js'

function HeroVisual() {
  const reduceMotion = useReducedMotion()
  const pointerX = useMotionValue(0)
  const pointerY = useMotionValue(0)
  const springX = useSpring(pointerX, { stiffness: 120, damping: 22, mass: 0.6 })
  const springY = useSpring(pointerY, { stiffness: 120, damping: 22, mass: 0.6 })
  const rotateY = useTransform(springX, [-1, 1], [-8, 8])
  const rotateX = useTransform(springY, [-1, 1], [6, -6])

  function handlePointerMove(event) {
    if (reduceMotion || event.pointerType === 'touch') {
      return
    }

    const bounds = event.currentTarget.getBoundingClientRect()
    pointerX.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 2)
    pointerY.set(((event.clientY - bounds.top) / bounds.height - 0.5) * 2)
  }

  function handlePointerLeave() {
    pointerX.set(0)
    pointerY.set(0)
  }

  return (
    <div className="hero-visual-wrap">
      <motion.div
        className="hero-art"
        role="img"
        aria-label="Layered 3D illustration of a responsive digital studio website"
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          rotateX: reduceMotion ? 0 : rotateX,
          rotateY: reduceMotion ? 0 : rotateY,
        }}
      >
        <div className="hero-art-glow" aria-hidden="true" />
        <div className="hero-art-orbit hero-art-orbit-one" aria-hidden="true" />
        <div className="hero-art-orbit hero-art-orbit-two" aria-hidden="true" />
        <div className="hero-art-label hero-art-label-top" aria-hidden="true">
          <span className="label-dot" /> Strategy meets standout design
        </div>
        <div className="hero-browser" aria-hidden="true">
          <div className="hero-browser-bar">
            <span className="browser-dots"><i /><i /><i /></span>
            <span className="hero-browser-url">Pawan Digital Studio · Preview</span>
            <span className="browser-menu">•••</span>
          </div>
          <div className="hero-browser-content">
            <div className="hero-mock-nav">
              <span className="hero-mock-logo">P<span>DS</span></span>
              <span className="hero-mock-links"><i /><i /><i /></span>
              <span className="hero-mock-cta">LET’S TALK <MoveUpRight size={9} /></span>
            </div>
            <div className="hero-mock-main">
              <div className="hero-mock-copy">
                <span className="hero-mock-kicker">A DIGITAL STUDIO FOR WHAT’S NEXT</span>
                <span className="hero-mock-heading">A clearer<br />kind of digital.</span>
                <span className="hero-mock-action">EXPLORE THE STUDIO <MoveUpRight size={10} /></span>
              </div>
              <div className="hero-mock-art">
                <div className="mock-art-sun" />
                <div className="mock-art-orbit" />
                <div className="mock-art-shape mock-art-shape-back" />
                <div className="mock-art-shape mock-art-shape-front" />
                <div className="mock-art-line" />
              </div>
            </div>
            <div className="hero-mock-footer">
              <span>DESIGNED WITH INTENTION</span>
              <span>01 — 03</span>
            </div>
          </div>
        </div>
        <div className="hero-mobile" aria-hidden="true">
          <div className="hero-mobile-speaker" />
          <span>P<span>DS</span></span>
          <div className="hero-mobile-art">
            <i />
            <b />
          </div>
          <div className="hero-mobile-lines"><i /><i /><i /></div>
        </div>
        <div className="hero-art-note" aria-hidden="true">
          <span>01</span>
          <div><b>Built around you</b><small>Responsive by design</small></div>
          <ArrowUpRight size={15} />
        </div>
      </motion.div>
      <p className="visual-caption">A concept, built to show what’s possible.</p>
    </div>
  )
}

export function Hero() {
  return (
    <section className="hero-section" id="top">
      <div className="hero-grid-pattern" aria-hidden="true" />
      <div className="hero-ambient hero-ambient-one" aria-hidden="true" />
      <div className="hero-ambient hero-ambient-two" aria-hidden="true" />
      <div className="shell hero-layout">
        <div className="hero-copy">
          <Reveal>
            <p className="eyebrow hero-eyebrow">
              <span className="status-dot" /> Independent digital studio · India
            </p>
            <h1>
              We build your
              <br />
              digital <span>presence.</span>
            </h1>
            <p className="hero-lede">
              Strategy, thoughtful design, and dependable web development for
              businesses in Bhopal and across India, ready to make their next move.
            </p>
            <div className="hero-actions">
              <a
                className="button button-primary"
                href="#contact"
                onClick={() => trackMainCtaClick('hero')}
              >
                Start a project <ArrowUpRight size={17} />
              </a>
              <a className="button button-secondary" href="#work">
                Explore selected work <ArrowUpRight size={17} />
              </a>
            </div>
            <div className="hero-proof">
              <span className="proof-line" />
              <span>Independent by choice. Exceptional by design.</span>
            </div>
          </Reveal>
        </div>

        <Reveal className="hero-visual-column" delay={0.12}>
          <HeroVisual />
        </Reveal>
      </div>
      <div className="shell hero-bottom">
        <span>WEB DESIGN & DEVELOPMENT</span>
        <span>FOUNDED BY PAWAN YADAV</span>
        <a href="#about" aria-label="Scroll to about section"><ArrowDown size={15} /></a>
      </div>
    </section>
  )
}
