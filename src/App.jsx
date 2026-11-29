import { About } from './components/About.jsx'
import { Contact } from './components/Contact.jsx'
import { FAQ } from './components/FAQ.jsx'
import { Hero } from './components/Hero.jsx'
import { ProjectDemo } from './components/ProjectDemo.jsx'
import { ProjectCaseStudy } from './components/ProjectCaseStudy.jsx'
import { Process } from './components/Process.jsx'
import { Projects } from './components/Projects.jsx'
import { Services } from './components/Services.jsx'
import { SiteFooter } from './components/SiteFooter.jsx'
import { SiteHeader } from './components/SiteHeader.jsx'
import { Testimonials } from './components/Testimonials.jsx'
import { WhyUs } from './components/WhyUs.jsx'
import { AssistantChat } from './components/AssistantChat.jsx'
import { projects } from './data/projects.js'
import './App.css'

function App() {
  const searchParams = new URLSearchParams(window.location.search)
  const demoId = searchParams.get('demo')
  const caseStudyId =
    searchParams.get('case-study') ??
    window.location.pathname.match(/^\/projects\/([^/]+)\/?$/)?.[1]
  const demoProject = projects.find(
    (project) => (project.slug === demoId || project.id === demoId) && project.demo,
  )
  const caseStudyProject = projects.find(
    (project) => project.slug === caseStudyId || project.id === caseStudyId,
  )

  if (demoProject) {
    return <ProjectDemo project={demoProject} />
  }

  if (caseStudyProject) {
    return <ProjectCaseStudy project={caseStudyProject} />
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main">
        <Hero />
        <About />
        <Services />
        <Projects />
        <Process />
        <WhyUs />
        <Testimonials />
        <FAQ />
        <Contact />
      </main>
      <SiteFooter />
      <AssistantChat />
    </>
  )
}

export default App
