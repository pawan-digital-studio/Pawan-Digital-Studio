import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowUpRight, MoveUpRight } from 'lucide-react'
import { updatePageMetadata } from '../utils/updatePageMetadata.js'

const currentYear = new Date().getFullYear()

export function ProjectCaseStudy({ project }) {
  const [selectedScreenshot, setSelectedScreenshot] = useState(null)
  const lightboxCloseButton = useRef(null)
  const returnFocusTarget = useRef(null)
  const screenshots = project.gallery?.filter(
    (screenshot) => screenshot.src !== project.thumbnail.src,
  ) ?? []

  useEffect(() => {
    if (!selectedScreenshot) {
      return undefined
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    lightboxCloseButton.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setSelectedScreenshot(null)
      } else if (event.key === 'Tab') {
        event.preventDefault()
        lightboxCloseButton.current?.focus()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      returnFocusTarget.current?.focus()
    }
  }, [selectedScreenshot])

  useEffect(() => {
    return updatePageMetadata({
      title: `${project.title} · Case Study · Pawan Digital Studio`,
      description: project.description,
    })
  }, [project.description, project.title])

  return (
    <div
      className={`case-study case-study-${project.slug}`}
      style={{ '--case-accent': project.accentColor }}
    >
      <a className="skip-link" href="#case-study-main">Skip to content</a>
      <div className="case-study-notice">
        <span>
          {project.projectType === 'Concept Demo'
            ? 'Concept Demo · Independent speculative work'
            : project.projectType}
        </span>
        <a href="/#work"><ArrowLeft size={14} /> Back to Projects</a>
      </div>
      <header className="case-study-header">
        <a className="case-study-brand" href="/" aria-label="Pawan Digital Studio home">
          <span className="brand-mark" aria-hidden="true">P</span>
          <span>Pawan Digital Studio</span>
        </a>
        {project.liveDemoUrl ? (
          <a className="case-study-header-link" href={project.liveDemoUrl}>
            View live demo <ArrowUpRight size={15} />
          </a>
        ) : (
          <span className="case-study-header-link is-disabled" aria-disabled="true">
            Live Demo unavailable
          </span>
        )}
      </header>

      <main id="case-study-main">
        <section className="case-study-hero">
          <div className="case-study-copy">
            <p className="case-study-kicker">
              {project.category} <span>·</span> {project.projectType}
            </p>
            <h1>{project.title}</h1>
            <p className="case-study-tagline">{project.tagline}</p>
            <p>{project.description}</p>
            {project.liveDemoUrl ? (
              <a className="case-study-demo" href={project.liveDemoUrl}>
                Live Demo <ArrowUpRight size={16} />
              </a>
            ) : (
              <button className="case-study-demo is-disabled" type="button" disabled>
                Live Demo unavailable
              </button>
            )}
          </div>
          <div className="case-study-image">
            <img
              src={project.thumbnail.src}
              alt={project.thumbnail.alt}
              decoding="async"
              fetchPriority="high"
            />
            <span>{project.projectType} · {project.title}</span>
          </div>
        </section>

        {screenshots.length > 0 && (
          <section className="case-study-gallery" aria-label="Project screenshots">
            {screenshots.map((screenshot) => (
              <figure key={screenshot.src}>
                <button
                  className="case-study-gallery-button"
                  type="button"
                  onClick={(event) => {
                    returnFocusTarget.current = event.currentTarget
                    setSelectedScreenshot(screenshot)
                  }}
                  aria-label={`View larger image: ${screenshot.alt}`}
                >
                  <img
                    src={screenshot.src}
                    alt={screenshot.alt}
                    loading="lazy"
                    decoding="async"
                  />
                </button>
              </figure>
            ))}
          </section>
        )}

        <section className="case-study-overview">
          <div>
            <span className="case-study-label">PROJECT OVERVIEW</span>
            <h2>{project.tagline}</h2>
          </div>
          <div className="case-study-overview-copy">
            <p>{project.description}</p>
            <dl className="case-study-facts">
              <div><dt>Category</dt><dd>{project.category}</dd></div>
              <div><dt>Industry</dt><dd>{project.industry}</dd></div>
              <div><dt>Project type</dt><dd>{project.projectType}</dd></div>
              <div><dt>Status</dt><dd>{project.status}</dd></div>
              {project.year && <div><dt>Year</dt><dd>{project.year}</dd></div>}
              {project.domain && <div><dt>Domain</dt><dd>{project.domain}</dd></div>}
            </dl>
          </div>
        </section>

        <section className="case-study-content">
          {project.objective && (
            <article>
              <span className="case-study-label">PROJECT OBJECTIVE</span>
              <h2>Objective</h2>
              <p>{project.objective}</p>
            </article>
          )}
          <article>
            <span className="case-study-label">
              {project.projectType === 'Concept Demo'
                ? 'CONCEPT BRIEF'
                : 'PROBLEM & REQUIREMENTS'}
            </span>
            <h2>Problem & requirements</h2>
            <p>{project.problem}</p>
          </article>
          <article>
            <span className="case-study-label">APPROACH</span>
            <h2>My approach</h2>
            <p>{project.approach}</p>
          </article>
          <article>
            <span className="case-study-label">SOLUTION</span>
            <h2>What was created</h2>
            <p>{project.solution}</p>
          </article>
        </section>

        <section className="case-study-details">
          <div className="case-study-detail-block">
            <span className="case-study-label">KEY FEATURES</span>
            <ul className="case-study-feature-list">
              {project.features.map((feature) => (
                <li key={feature}>{feature}</li>
              ))}
            </ul>
          </div>
          <div className="case-study-detail-block">
            <span className="case-study-label">TECHNOLOGY STACK</span>
            <ul className="case-study-tech-list">
              {project.technologies.map((technology) => (
                <li key={technology}>{technology}</li>
              ))}
            </ul>
          </div>
          <div className="case-study-detail-block">
            <span className="case-study-label">ROLE & CONTRIBUTION</span>
            <p>{project.role}</p>
          </div>
        </section>

        <section className="case-study-footer">
          <p>Have a project in mind?</p>
          <a href="/#contact">Let’s make it yours <MoveUpRight size={16} /></a>
        </section>
      </main>
      <footer className="case-study-bottom">
        <span>© {currentYear} Pawan Digital Studio</span>
        <span>{project.projectType} · {project.title}</span>
      </footer>
      {selectedScreenshot && (
        <div
          className="case-study-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={selectedScreenshot.alt}
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setSelectedScreenshot(null)
            }
          }}
        >
          <button
            className="case-study-lightbox-close"
            type="button"
            ref={lightboxCloseButton}
            onClick={() => setSelectedScreenshot(null)}
            aria-label="Close image preview"
          >
            Close
          </button>
          <img
            src={selectedScreenshot.src}
            alt={selectedScreenshot.alt}
            decoding="async"
          />
        </div>
      )}
    </div>
  )
}
