import { lazy, Suspense, useEffect } from 'react'
import { About } from './components/About.jsx'
import { AnalyticsConsent } from './components/AnalyticsConsent.jsx'
import { Contact } from './components/Contact.jsx'
import { FAQ } from './components/FAQ.jsx'
import { Hero } from './components/Hero.jsx'
import { Process } from './components/Process.jsx'
import { Projects } from './components/Projects.jsx'
import { Services } from './components/Services.jsx'
import { SiteFooter } from './components/SiteFooter.jsx'
import { SiteHeader } from './components/SiteHeader.jsx'
import { Testimonials } from './components/Testimonials.jsx'
import { WhyUs } from './components/WhyUs.jsx'
import { projects } from './data/projects.js'
import './App.css'
import { resolveAppRoute } from './utils/routes.js'
import { trackPageView } from './utils/analytics.js'
import { updatePageMetadata } from './utils/updatePageMetadata.js'

const ProjectDemo = lazy(() => import('./components/ProjectDemo.jsx')
  .then((module) => ({ default: module.ProjectDemo })))
const ProjectCaseStudy = lazy(() => import('./components/ProjectCaseStudy.jsx')
  .then((module) => ({ default: module.ProjectCaseStudy })))
const AssistantChat = lazy(() => import('./components/AssistantChat.jsx')
  .then((module) => ({ default: module.AssistantChat })))
const AccountSettings = lazy(() => import('./components/AccountSettings.jsx')
  .then((module) => ({ default: module.AccountSettings })))
const AdminEnquiries = lazy(() => import('./components/AdminEnquiries.jsx')
  .then((module) => ({ default: module.AdminEnquiries })))
const ForgotPasswordPage = lazy(() => import('./components/AuthPages.jsx')
  .then((module) => ({ default: module.ForgotPasswordPage })))
const ResetPasswordPage = lazy(() => import('./components/AuthPages.jsx')
  .then((module) => ({ default: module.ResetPasswordPage })))
const SignupPage = lazy(() => import('./components/AuthPages.jsx')
  .then((module) => ({ default: module.SignupPage })))
const VerifyEmailPage = lazy(() => import('./components/AuthPages.jsx')
  .then((module) => ({ default: module.VerifyEmailPage })))
const TwoFactorLogin = lazy(() => import('./components/TwoFactorLogin.jsx')
  .then((module) => ({ default: module.TwoFactorLogin })))
const SupportChat = lazy(() => import('./components/SupportChat.jsx')
  .then((module) => ({ default: module.SupportChat })))

function App() {
  const route = resolveAppRoute(window.location.pathname, window.location.search)
  const demoProject = projects.find(
    (project) => (
      (project.slug === route.slug || project.id === route.slug) &&
      project.demo
    ),
  )
  const caseStudyProject = projects.find(
    (project) => project.slug === route.slug || project.id === route.slug,
  )

  return (
    <>
      <AnalyticsConsent />
      <PageMetadata
        route={route}
        demoProject={demoProject}
        caseStudyProject={caseStudyProject}
      />
      <Suspense fallback={<main className="route-loading" role="status">Loading page…</main>}>
        <AppContent
          route={route}
          demoProject={demoProject}
          caseStudyProject={caseStudyProject}
        />
      </Suspense>
    </>
  )
}

function PageMetadata({ route, demoProject, caseStudyProject }) {
  useEffect(() => {
    const project = route.type === 'demo' ? demoProject : caseStudyProject
    const privateRoutes = {
      account: ['Account | Pawan Digital Studio', 'Manage your Pawan Digital Studio account.'],
      'admin-dashboard': ['Admin | Pawan Digital Studio', 'Pawan Digital Studio administration.'],
      'admin-enquiries': ['Admin Enquiries | Pawan Digital Studio', 'Manage customer enquiries.'],
      'admin-settings': ['Admin Settings | Pawan Digital Studio', 'Manage studio settings.'],
      'admin-support': ['Admin Support | Pawan Digital Studio', 'Manage customer support conversations.'],
      chat: ['Customer Support | Pawan Digital Studio', 'Contact Pawan Digital Studio customer support.'],
      'forgot-password': ['Reset Password | Pawan Digital Studio', 'Request a password reset for your account.'],
      'not-found': ['Page Not Found | Pawan Digital Studio', 'The requested page could not be found.'],
      'reset-password': ['Set a New Password | Pawan Digital Studio', 'Set a new password for your Pawan Digital Studio account.'],
      signup: ['Create an Account | Pawan Digital Studio', 'Create a Pawan Digital Studio account.'],
      'two-factor': ['Two-Factor Verification | Pawan Digital Studio', 'Verify your sign-in with two-factor authentication.'],
      'verify-email': ['Verify Email | Pawan Digital Studio', 'Verify your Pawan Digital Studio account email.'],
    }

    if (project) {
      const isDemo = route.type === 'demo'
      return updatePageMetadata({
        title: isDemo
          ? `${project.title} Concept Preview | Pawan Digital Studio`
          : `${project.title} Case Study | Pawan Digital Studio`,
        description: isDemo
          ? `Explore the ${project.title} website concept by Pawan Digital Studio. ${project.description}`
          : project.description,
        canonicalPath: isDemo ? project.caseStudyUrl : `/projects/${project.slug}`,
        robots: isDemo ? 'noindex,follow' : 'index,follow',
      })
    }

    const routeMetadata = privateRoutes[route.type]
    if (routeMetadata) {
      return updatePageMetadata({
        title: routeMetadata[0],
        description: routeMetadata[1],
        robots: 'noindex,follow',
      })
    }

    if (route.type !== 'home') {
      return updatePageMetadata({
        title: 'Page Not Found | Pawan Digital Studio',
        description: 'The requested page could not be found.',
        robots: 'noindex,follow',
      })
    }

    return updatePageMetadata({
      title: 'Web Design & Development in Bhopal, India | Pawan Digital Studio',
      description: 'Pawan Digital Studio designs and develops responsive business websites, e-commerce stores, and portfolios for businesses in Bhopal and across India.',
      canonicalPath: '/',
    })
  }, [caseStudyProject, demoProject, route.type])

  useEffect(() => {
    if (route.type === 'home') {
      trackPageView('/')
    } else if (route.type === 'demo' && demoProject) {
      trackPageView(`/?demo=${demoProject.slug}`)
    } else if (route.type === 'case-study' && caseStudyProject) {
      trackPageView(`/projects/${caseStudyProject.slug}`)
    }
  }, [caseStudyProject, demoProject, route.type])

  return null
}

function AppContent({ route, demoProject, caseStudyProject }) {
  const authPage = {
    'forgot-password': <ForgotPasswordPage />,
    'reset-password': <ResetPasswordPage />,
    signup: <SignupPage />,
    'verify-email': <VerifyEmailPage />,
  }[route.type]

  if (route.type === 'demo') {
    return demoProject
      ? <ProjectDemo project={demoProject} />
      : <NotFoundPage />
  }

  if (route.type === 'case-study') {
    return caseStudyProject
      ? <ProjectCaseStudy project={caseStudyProject} />
      : <NotFoundPage />
  }

  if (route.type === 'not-found') {
    return <NotFoundPage />
  }

  if (
    route.type === 'admin-dashboard' ||
    route.type === 'admin-enquiries' ||
    route.type === 'admin-support' ||
    route.type === 'admin-settings'
  ) {
    const initialView = {
      'admin-dashboard': 'overview',
      'admin-enquiries': 'enquiries',
      'admin-support': 'support',
      'admin-settings': 'settings',
    }[route.type]
    return (
      <>
        <a className="skip-link" href="#admin-enquiries-main">Skip to content</a>
        <SiteHeader />
        <main id="admin-enquiries-main">
          <AdminEnquiries initialView={initialView} />
        </main>
        <SiteFooter />
        <SupportChat />
      </>
    )
  }

  if (route.type === 'chat') {
    return (
      <>
        <a className="skip-link" href="#support-main">Skip to content</a>
        <SiteHeader />
        <main id="support-main">
          <section className="support-route section-pad">
            <div className="shell">
              <p className="account-kicker">Private customer support</p>
              <h1>Chat with the studio team</h1>
              <p>Sign in to continue a private conversation with Pawan Digital Studio.</p>
            </div>
          </section>
        </main>
        <SiteFooter />
        <SupportChat initiallyOpen />
      </>
    )
  }

  if (route.type === 'account') {
    return (
      <>
        <a className="skip-link" href="#account-main">Skip to content</a>
        <SiteHeader />
        <main id="account-main">
          <AccountSettings />
        </main>
        <SiteFooter />
        <SupportChat />
      </>
    )
  }

  if (route.type === 'two-factor') {
    return (
      <>
        <a className="skip-link" href="#two-factor-main">Skip to content</a>
        <SiteHeader />
        <main id="two-factor-main">
          <TwoFactorLogin />
        </main>
        <SiteFooter />
        <SupportChat />
      </>
    )
  }

  if (authPage) {
    return (
      <>
        <a className="skip-link" href="#auth-main">Skip to content</a>
        <SiteHeader />
        <main id="auth-main">{authPage}</main>
        <SiteFooter />
        <SupportChat />
      </>
    )
  }

  if (route.type !== 'home') return <NotFoundPage />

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
      <SupportChat />
    </>
  )
}

function NotFoundPage() {
  return (
    <>
      <a className="skip-link" href="#not-found-main">Skip to content</a>
      <SiteHeader />
      <main className="route-not-found section-pad" id="not-found-main">
        <div className="shell">
          <p className="account-kicker">404 · Page not found</p>
          <h1>This page isn’t here.</h1>
          <p>Check the link or return to the Pawan Digital Studio home page.</p>
          <a className="account-submit" href="/">Back to Home</a>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}

export default App
