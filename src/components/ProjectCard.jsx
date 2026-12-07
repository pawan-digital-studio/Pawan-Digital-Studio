import { ArrowUpRight, MoveUpRight } from 'lucide-react'
import { Reveal } from './Reveal.jsx'
import { trackProjectDemoClick } from '../utils/analytics.js'

export function ProjectCard({ project, index }) {
  return (
    <Reveal className="project-card" delay={index * 0.08}>
      <div
        className={`project-image project-image-${project.slug}`}
        style={{ '--project-accent': project.accentColor }}
      >
        <div className="project-window" aria-hidden="true">
          <span className="project-window-dots"><i /><i /><i /></span>
          <span>{project.domain || 'Concept preview'}</span>
          <ArrowUpRight size={13} />
        </div>
        <img
          src={project.thumbnail.src}
          alt={project.thumbnail.alt}
          loading="lazy"
          decoding="async"
        />
        <span className="concept-badge">{project.projectType}</span>
        <span className="project-image-number">0{index + 1}</span>
      </div>
      <div className="project-meta">
        <span>{project.category}</span>
        <span>{project.industry}</span>
      </div>
      <h3>{project.title}</h3>
      <p className="project-description">{project.description}</p>
      <div className="project-stack">
        <span className="project-stack-label">Technology stack</span>
        <ul aria-label={`${project.title} technology stack`}>
          {project.technologies.map((technology) => (
            <li key={technology}>{technology}</li>
          ))}
        </ul>
      </div>
      <div className="project-actions">
        {project.liveDemoUrl ? (
          <a
            className="project-link project-link-primary"
            href={project.liveDemoUrl}
            aria-label={`Open ${project.title} live demo in a new tab`}
            onClick={() => trackProjectDemoClick(project.slug)}
            rel="noopener noreferrer"
            target="_blank"
          >
            Live Demo <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        ) : (
          <button
            className="project-link project-link-primary"
            type="button"
            disabled
            aria-label={`Live demo unavailable for ${project.title}`}
          >
            Live Demo unavailable
          </button>
        )}
        {project.caseStudyUrl && (
          <a
            className="project-link project-link-secondary"
            href={project.caseStudyUrl}
            aria-label={`Read the ${project.title} case study`}
          >
            Case Study <MoveUpRight size={15} aria-hidden="true" />
          </a>
        )}
        {project.githubUrl && (
          <a
            className="project-link project-link-secondary"
            href={project.githubUrl}
            aria-label={`View the ${project.title} GitHub repository`}
            rel="noopener noreferrer"
            target="_blank"
          >
            GitHub Repository <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        )}
      </div>
    </Reveal>
  )
}
