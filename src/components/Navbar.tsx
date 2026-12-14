import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  ArrowUpRight,
  Briefcase,
  ChevronDown,
  GraduationCap,
  Home,
  Layers,
  Menu,
  Moon,
  Sun,
  Users,
  X,
} from 'lucide-react'
import './navbar.css'

const items = [
  { id: 'home', label: 'Home', Icon: Home },
  {
    id: 'ecosystem',
    label: 'Ecosystem',
    Icon: Layers,
    children: [
      { href: '#ecosystem', label: 'Explore initiatives' },
      { href: '#pathway-compass', label: 'Pathway Compass' },
    ],
  },
  { id: 'immersion', label: 'Immersion', Icon: GraduationCap },
  { id: 'projects', label: 'Live Projects', Icon: Briefcase },
  { id: 'community', label: 'Community', Icon: Users },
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
  const [active, setActive] = useState('home')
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

  // Highlight the section currently on screen.
  useEffect(() => {
    const onScroll = () => {
      const marker = window.innerHeight * 0.4
      let current = 'home'
      items.forEach(({ id }) => {
        const section = document.getElementById(id)
        if (section && section.getBoundingClientRect().top <= marker) current = id
      })
      setActive(current)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // Slide the highlight under the active item.
  useEffect(() => {
    const move = () => {
      const node = links.current[active]
      if (node) setPill({ left: node.offsetLeft, width: node.offsetWidth })
    }
    move()
    void document.fonts.ready.then(move)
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
      <a href="#home" className="brand" onClick={close}>
        <span className="brand-mark">i.</span>
        <span className="brand-name">interact<span className="brand-light">up</span></span>
      </a>

      <nav className={`nav-links ${menuOpen ? 'open' : ''}`} aria-label="Main navigation">
        <span className="nav-pill" style={{ left: pill.left, width: pill.width }} />

        {items.map(({ id, label, Icon, children }) => (
          <div
            key={id}
            className="nav-item"
            ref={(node) => {
              links.current[id] = node
            }}
            onMouseEnter={() => children && setDropdown(true)}
            onMouseLeave={() => children && setDropdown(false)}
          >
            <a href={`#${id}`} className={active === id ? 'active' : ''} onClick={close}>
              <Icon size={15} />
              {label}
            </a>

            {children && (
              <>
                <button
                  type="button"
                  className={`nav-caret ${active === id ? 'active' : ''}`}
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

        <a href="#contact" className="nav-cta" onClick={close}>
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
      </div>
    </header>
  )
}

export default Navbar
