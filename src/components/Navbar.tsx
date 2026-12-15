import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Briefcase,
  ChevronDown,
  Flame,
  GraduationCap,
  Home,
  Layers,
  Megaphone,
  Menu,
  Mic,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { navigate, useLocation } from '../lib/router'
import ThemeToggle from './ThemeToggle'
import './navbar.css'

const items = [
  { path: '/', href: '/#home', label: 'Home', Icon: Home },
  {
    path: '/ecosystem',
    href: '/ecosystem',
    label: 'Ecosystem',
    Icon: Layers,
    children: [
      { href: '/ecosystem#ecosystem', label: 'Explore initiatives' },
      { href: '/ecosystem#pathway-compass', label: 'Pathway Compass' },
    ],
  },
  { path: '/immersion', href: '/immersion', label: 'Immersion', Icon: GraduationCap },
  { path: '/projects', href: '/projects', label: 'Live Projects', Icon: Briefcase },
  { path: '/community', href: '/community', label: 'Community', Icon: Users },
  { path: '/booth', href: '/booth', label: 'Speaker Booth', Icon: Mic },
  { path: '/streak', href: '/streak', label: 'Streak Arena', Icon: Flame },
  { path: '/announcements', href: '/announcements', label: 'Announcements', Icon: Megaphone },
]

function Navbar({ activeSectionId }: { activeSectionId?: string }) {
  const { pathname: active } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [hoverDropdown, setHoverDropdown] = useState(false)
  const [pinnedDropdown, setPinnedDropdown] = useState(false)
  const [pill, setPill] = useState({ left: 0, width: 0 })
  const links = useRef<Record<string, HTMLElement | null>>({})
  const dropdown = hoverDropdown || pinnedDropdown
  const isContactActive = activeSectionId === 'contact'

  // Slide the highlight under the active item.
  useEffect(() => {
    const move = () => {
      const node = links.current[active]
      setPill(node ? { left: node.offsetLeft, width: node.offsetWidth } : { left: 0, width: 0 })
    }
    move()
    void document.fonts?.ready?.then(move)
    window.addEventListener('resize', move)
    return () => window.removeEventListener('resize', move)
  }, [active])

  const close = () => {
    setMenuOpen(false)
    setHoverDropdown(false)
    setPinnedDropdown(false)
  }

  return (
    <header className="nav-shell">
      <a
        href="/#home"
        className="brand"
        aria-label="InteractUp home"
        onClick={close}
      >
        <span className="brand-mark">i.</span>
        <span className="brand-name">interact<span className="brand-light">up</span></span>
      </a>

      <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
        <span className="nav-pill" style={{ left: pill.left, width: pill.width }} />

        {items.map(({ path, href, label, Icon, children }) => (
          <div
            key={path}
            className="nav-item"
            ref={(node) => {
              links.current[path] = node
            }}
            onMouseEnter={() => children && setHoverDropdown(true)}
            onMouseLeave={() => {
              if (!children) return
              setHoverDropdown(false)
              setPinnedDropdown(false)
            }}
          >
            <a
              href={href}
              className={active === path ? 'active' : ''}
              aria-current={active === path ? 'page' : undefined}
              onClick={close}
            >
              <Icon size={15} />
              {label}
            </a>

            {children && (
              <>
                <button
                  type="button"
                  className={`nav-caret ${active === path ? 'active' : ''}`}
                  aria-label={`More in ${label}`}
                  aria-expanded={dropdown}
                  onClick={() => setPinnedDropdown((open) => !open)}
                >
                  <ChevronDown size={14} />
                </button>
                <div className={`nav-dropdown ${dropdown ? 'show' : ''}`}>
                  {children.map((child) => (
                    <a
                      key={child.href}
                      href={child.href}
                      onClick={close}
                    >
                      {child.label}
                    </a>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
      </nav>

      <div className="nav-actions">
        <ThemeToggle className="nav-round" />

        <a
          href="#contact"
          className={`nav-cta ${isContactActive ? 'active' : ''}`}
          onClick={close}
        >
          Let's connect <ArrowUpRight size={15} />
        </a>

        <button
          type="button"
          className="nav-round nav-burger"
          aria-label="Menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>

        <a
          href="/team/login"
          className="nav-round nav-team-link"
          aria-label="Team Login"
          title="Team Login"
          onClick={(event) => {
            event.preventDefault()
            close()
            navigate('/team/login')
          }}
        >
          <UserRound size={17} />
        </a>
      </div>
    </header>
  )
}

export default Navbar
