import { useState } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { useSession } from '../context/useSession.js'
import { trackMainCtaClick } from '../utils/analytics.js'

const links = [
  { href: '#services', label: 'Services' },
  { href: '#work', label: 'Selected work' },
  { href: '#process', label: 'Our process' },
  { href: '#about', label: 'About' },
]

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)
  const { user } = useSession()
  const currentPath = window.location.pathname.replace(/\/+$/, '')
  const isAccountPage = currentPath === '/account' || currentPath === '/settings'
  const isInteriorPage = currentPath !== ''
  const userLabel = user ? 'Account settings' : 'Log in'

  function handleHeaderKeyDown(event) {
    if (event.key !== 'Escape' || !menuOpen) {
      return
    }

    setMenuOpen(false)
    event.currentTarget.querySelector('.menu-toggle').focus()
  }

  return (
    <header className="site-header" onKeyDown={handleHeaderKeyDown}>
      <div className="shell header-inner">
        <a
          className="brand"
          href={isInteriorPage ? '/#top' : '#top'}
          aria-label="Pawan Digital Studio home"
          onClick={() => setMenuOpen(false)}
        >
          <span className="brand-mark" aria-hidden="true">P</span>
          <span className="brand-name">
            Pawan Digital Studio
            <span>Independent digital partner</span>
          </span>
        </a>

        <button
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          type="button"
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <nav
          className={`primary-nav${menuOpen ? ' is-open' : ''}`}
          id="primary-navigation"
          aria-label="Main navigation"
        >
          {links.map((link) => (
            <a
              key={link.href}
              href={isInteriorPage ? `/${link.href}` : link.href}
              onClick={() => setMenuOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <a
            aria-current={isAccountPage ? 'page' : undefined}
            className="nav-account"
            href="/account"
            onClick={() => setMenuOpen(false)}
          >
            {userLabel}
          </a>
          {!user && (
            <a
              aria-current={currentPath === '/signup' ? 'page' : undefined}
              className="nav-signup"
              href="/signup"
              onClick={() => setMenuOpen(false)}
            >
              Sign up
            </a>
          )}
          {user?.role === 'admin' && (
            <>
              <a
                aria-current={currentPath === '/admin/enquiries' ? 'page' : undefined}
                className="nav-account"
                href="/admin/enquiries"
                onClick={() => setMenuOpen(false)}
              >
                Admin enquiries
              </a>
              <a
                aria-current={currentPath === '/admin/support' ? 'page' : undefined}
                className="nav-account"
                href="/admin/support"
                onClick={() => setMenuOpen(false)}
              >
                Support inbox
              </a>
            </>
          )}
          {user?.role === 'owner' && (
            <>
              <a className="nav-account" href="/admin/enquiries" onClick={() => setMenuOpen(false)}>
                Admin enquiries
              </a>
              <a className="nav-account" href="/admin/support" onClick={() => setMenuOpen(false)}>
                Support inbox
              </a>
            </>
          )}
          {user?.role === 'customer' && (
            <a className="nav-account" href="/chat" onClick={() => setMenuOpen(false)}>
              Live chat
            </a>
          )}
          <a
            className="nav-cta"
            href={isInteriorPage ? '/#contact' : '#contact'}
            onClick={() => {
              setMenuOpen(false)
              trackMainCtaClick('header')
            }}
          >
            Start a project <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </nav>
      </div>
    </header>
  )
}
