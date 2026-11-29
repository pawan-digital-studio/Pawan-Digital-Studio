import { useEffect } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { updatePageMetadata } from '../utils/updatePageMetadata.js'

export function ProjectDemo({ project }) {
  const { demo } = project

  useEffect(() => {
    return updatePageMetadata({
      title: `${project.title} · Concept Preview · Pawan Digital Studio`,
      description: `Concept demo for ${project.title}. ${project.description}`,
    })
  }, [project.description, project.title])

  return (
    <div
      className={`demo-site demo-theme-${project.slug}`}
      style={{ '--demo-accent': project.accentColor }}
    >
      <a className="skip-link" href="#demo-main">Skip to content</a>
      <div className="demo-notice">
        <span>{project.projectType} by Pawan Digital Studio</span>
        <a href="/">Back to studio <ArrowUpRight size={14} /></a>
      </div>
      <header className="demo-header">
        <a className="demo-brand" href="#top">{demo.brand}</a>
        <nav aria-label={`${demo.brand} navigation`}>
          <a href="#story">Our approach</a>
          <a href="#collection">Discover</a>
        </nav>
        <a className="demo-header-cta" href="#collection">
          {demo.action} <ArrowUpRight size={15} />
        </a>
      </header>

      <main id="demo-main">
        <section className="demo-hero" id="top">
          <div className="demo-hero-copy">
            <p className="demo-eyebrow">{demo.eyebrow}</p>
            <h1>{demo.headline}</h1>
            <p className="demo-intro">{demo.intro}</p>
            <a className="demo-primary-cta" href="#collection">
              {demo.action} <ArrowUpRight size={16} />
            </a>
          </div>
          <div className="demo-hero-image">
            <img
              src={project.thumbnail.src}
              alt={project.thumbnail.alt}
              decoding="async"
              fetchPriority="high"
            />
            <span>{project.category}</span>
          </div>
        </section>

        <section className="demo-story" id="story">
          <p>Made with intention</p>
          <h2>{demo.sectionTitle}</h2>
          <span>{demo.sectionText}</span>
        </section>

        <section className="demo-highlights" id="collection">
          {demo.highlights.map((highlight, index) => (
            <article key={highlight.title}>
              <span>0{index + 1}</span>
              <h3>{highlight.title}</h3>
              <p>{highlight.description}</p>
            </article>
          ))}
        </section>
      </main>

      <footer className="demo-footer" id="contact">
        <span>{demo.brand} · {project.projectType}</span>
        <a href="/">Explore Pawan Digital Studio <ArrowUpRight size={14} /></a>
      </footer>
    </div>
  )
}
