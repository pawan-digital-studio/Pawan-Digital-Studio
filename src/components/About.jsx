import { ArrowUpRight, Compass, Eye, Sparkles, Target } from 'lucide-react'
import { Reveal } from './Reveal.jsx'

const principles = [
  {
    number: '01',
    icon: Target,
    title: 'Mission',
    description:
      'Create thoughtful websites that help businesses present themselves clearly and confidently online.',
  },
  {
    number: '02',
    icon: Eye,
    title: 'Vision',
    description:
      'Make considered, modern digital experiences an accessible foundation for businesses of every size.',
  },
  {
    number: '03',
    icon: Compass,
    title: 'Our approach',
    description:
      'Listen first, align on the goal, design around real needs, then build, review, and refine together.',
  },
]

const studioValues = [
  {
    number: '01',
    title: 'Quality in the details',
    description: 'Careful craft across design, content, and development.',
  },
  {
    number: '02',
    title: 'Modern by design',
    description: 'Clear visual systems shaped around each business.',
  },
  {
    number: '03',
    title: 'Responsive, always',
    description: 'Experiences made to work across screen sizes.',
  },
  {
    number: '04',
    title: 'Client satisfaction',
    description: 'Open communication and considered review at every step.',
  },
]

export function About() {
  return (
    <section className="about-section section-pad" id="about">
      <div className="shell">
        <Reveal className="about-heading">
          <p className="eyebrow"><span>01</span> About Pawan Digital Studio</p>
          <div className="about-heading-copy">
            <h2>Independent studio.<br /><span>Digital made with purpose.</span></h2>
            <p>
              Professional web design and development for businesses ready to
              build a thoughtful, effective presence online.
            </p>
          </div>
        </Reveal>

        <div className="about-main">
          <Reveal className="about-profile">
            <figure className="about-photo">
              <img
                src="/Document_Photo1.png"
                alt="Pawan Yadav, founder of Pawan Digital Studio"
                loading="lazy"
                decoding="async"
              />
              <figcaption>
                <Sparkles size={14} aria-hidden="true" />
                Independent by choice. Personal by nature.
              </figcaption>
            </figure>
            <div className="about-profile-meta">
              <span className="about-profile-mark" aria-hidden="true">P</span>
              <div>
                <h3>Pawan Yadav</h3>
                <p>Founder · Pawan Digital Studio</p>
              </div>
              <span className="about-profile-role">Design & development</span>
            </div>
          </Reveal>

          <Reveal className="about-story" delay={0.1}>
            <p className="about-story-kicker">WEB DESIGN & DEVELOPMENT</p>
            <h3 className="about-story-title">
              A professional studio for a more considered online presence.
            </h3>
            <p className="about-story-copy">
              Founded by Pawan Yadav, Pawan Digital Studio brings modern design
              and dependable development together. We work closely with
              businesses to understand their goals and create responsive
              websites that are clear, useful, and true to their identity.
            </p>

            <div className="about-principles">
              {principles.map(({ number, icon: Icon, title, description }) => (
                <article className="about-principle" key={title}>
                  <div className="about-principle-top">
                    <span>{number}</span>
                    <Icon size={17} strokeWidth={1.6} aria-hidden="true" />
                  </div>
                  <h4>{title}</h4>
                  <p>{description}</p>
                </article>
              ))}
            </div>

            <a className="about-contact-link" href="#contact">
              Let’s discuss your project <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </Reveal>
        </div>

        <div className="about-values" aria-label="Studio commitments">
          {studioValues.map((value) => (
            <article className="about-value" key={value.number}>
              <span>{value.number} / STUDIO COMMITMENT</span>
              <h3>{value.title}</h3>
              <p>{value.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
