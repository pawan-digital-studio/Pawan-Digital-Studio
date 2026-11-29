import { projects } from '../data/projects.js'
import { ProjectCard } from './ProjectCard.jsx'
import { Reveal } from './Reveal.jsx'

export function Projects() {
  return (
    <section className="projects-section section-pad" id="work">
      <div className="shell">
        <Reveal className="section-heading-row projects-heading">
          <div>
            <p className="eyebrow"><span>03</span> Selected work</p>
            <h2>Concepts with a point of view.</h2>
          </div>
          <p className="section-aside">
            Independent concept projects, each with an interactive preview
            and a closer look at the thinking behind the design.
          </p>
        </Reveal>
        <div className="project-grid">
          {projects.filter((project) => project.featured).map((project, index) => (
            <ProjectCard key={project.id} project={project} index={index} />
          ))}
        </div>
      </div>
    </section>
  )
}
