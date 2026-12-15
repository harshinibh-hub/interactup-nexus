import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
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
  Moon,
  Sun,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { navigate, useLocation } from '../lib/router'
import './navbar.css'

const items = [
  { path: '/', label: 'Home', Icon: Home },
  {
    path: '/ecosystem',
    label: 'Ecosystem',
    Icon: Layers,
    children: [
      { href: '/ecosystem#ecosystem', label: 'Explore initiatives' },
      { href: '/ecosystem#pathway-compass', label: 'Pathway Compass' },
    ],
  },
  { path: '/immersion', label: 'Immersion', Icon: GraduationCap },
  { path: '/projects', label: 'Live Projects', Icon: Briefcase },
  { path: '/community', label: 'Community', Icon: Users },
  { path: '/streak', label: 'Streak Arena', Icon: Flame },
  { path: '/announcements', label: 'Announcements', Icon: Megaphone },
]

function startingTheme() {
  try {
    const saved = localStorage.getItem('interactup-theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    // Storage can be blocked; fall back to the device setting.
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function Navbar() {
  const [theme, setTheme] = useState<'light' | 'dark'>(startingTheme)
  const { pathname: active } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropdown, setDropdown] = useState(false)
  const [pill, setPill] = useState({ left: 0, width: 0 })
  const links = useRef<Record<string, HTMLElement | null>>({})

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('interactup-theme', theme)
    } catch {
      // The theme still works for this visit.
    }
  }, [theme])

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

  // The new theme grows as a circle out of the button that was clicked.
  const toggleTheme = (event: React.MouseEvent<HTMLButtonElement>) => {
    const next = theme === 'light' ? 'dark' : 'light'
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!document.startViewTransition || calm) {
      setTheme(next)
      return
    }

    const box = event.currentTarget.getBoundingClientRect()
    const root = document.documentElement
    root.style.setProperty('--reveal-x', `${box.left + box.width / 2}px`)
    root.style.setProperty('--reveal-y', `${box.top + box.height / 2}px`)

    document.startViewTransition(() => {
      root.dataset.theme = next
      flushSync(() => setTheme(next))
    })
  }

  const close = () => {
    setMenuOpen(false)
    setDropdown(false)
  }

  return (
    <header className="nav-shell">
      <a href="/" className="brand" aria-label="InteractUp home" onClick={close}>
        <span className="brand-mark">i.</span>
        <span className="brand-name">interact<span className="brand-light">up</span></span>
      </a>

      <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
        <span className="nav-pill" style={{ left: pill.left, width: pill.width }} />

        {items.map(({ path, label, Icon, children }) => (
          <div
            key={path}
            className="nav-item"
            ref={(node) => {
              links.current[path] = node
            }}
            onMouseEnter={() => children && setDropdown(true)}
            onMouseLeave={() => children && setDropdown(false)}
          >
            <a
              href={path}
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
                  onClick={() => setDropdown(!dropdown)}
                >
                  <ChevronDown size={14} />
                </button>
                <div className={`nav-dropdown ${dropdown ? 'show' : ''}`}>
                  {children.map((child) => (
                    <a key={child.href} href={child.href} onClick={close}>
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
        <button
          type="button"
          className="nav-round"
          onClick={toggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        >
          {theme === 'light' ? <Moon size={17} /> : <Sun size={17} />}
        </button>

        <a
          href="#contact"
          className="nav-cta"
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
