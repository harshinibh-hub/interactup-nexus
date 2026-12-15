import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Briefcase,
  ChevronDown,
  GraduationCap,
  Home,
  Layers,
  Menu,
  UserRound,
  Users,
  X,
} from 'lucide-react'
import { useScrollSpy } from '../hooks/useScrollSpy'
import { navigate } from '../lib/router'
import ThemeToggle from './ThemeToggle'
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

function Navbar() {
  const { activeNavId: active, notifyProgrammaticNavigation } = useScrollSpy()
  const [menuOpen, setMenuOpen] = useState(false)
  const [dropdown, setDropdown] = useState(false)
  const [pill, setPill] = useState({ left: 0, width: 0 })
  const links = useRef<Record<string, HTMLElement | null>>({})

  // Slide the highlight under the active item.
  useEffect(() => {
    const move = () => {
      const node = links.current[active]
      if (node) setPill({ left: node.offsetLeft, width: node.offsetWidth })
    }
    move()
    void document.fonts?.ready?.then(move)
    window.addEventListener('resize', move)
    return () => window.removeEventListener('resize', move)
  }, [active])

  const handleSectionSelect = (sectionId: string) => {
    notifyProgrammaticNavigation(sectionId)
    setMenuOpen(false)
    setDropdown(false)
  }

  const close = () => {
    setMenuOpen(false)
    setDropdown(false)
  }

  return (
    <header className="nav-shell">
      <a
        href="#home"
        className="brand"
        onClick={() => handleSectionSelect('home')}
      >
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
            <a
              href={`#${id}`}
              className={active === id ? 'active' : ''}
              aria-current={active === id ? 'location' : undefined}
              onClick={() => handleSectionSelect(id)}
            >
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
                    <a
                      key={child.href}
                      href={child.href}
                      onClick={() => handleSectionSelect(child.href.slice(1))}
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
          className="nav-cta"
          onClick={() => handleSectionSelect('contact')}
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
