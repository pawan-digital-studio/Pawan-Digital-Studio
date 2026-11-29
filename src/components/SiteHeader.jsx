import { useState } from 'react'
import { ArrowUpRight, Menu, X } from 'lucide-react'

const links = [
  { href: '#services', label: 'Services' },
  { href: '#work', label: 'Selected work' },
  { href: '#process', label: 'Our process' },
  { href: '#about', label: 'About' },
]

export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false)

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
          href="#top"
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
            <a key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>
              {link.label}
            </a>
          ))}
          <a
            className="nav-cta"
            href="#contact"
            onClick={() => setMenuOpen(false)}
          >
            Start a project <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </nav>
      </div>
    </header>
  )
}
