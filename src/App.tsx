
import { useEffect, useRef } from 'react'
import {
  ArrowDown,
  ArrowUpRight,
  Menu,
  MoveUpRight,
} from 'lucide-react'

function CursorOrb() {
  const orbRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const orb = orbRef.current
    if (!orb) return

    // Don't show the custom cursor effect on touch devices.
    if (window.matchMedia('(pointer: coarse)').matches) return

    let frame = 0

    const handleMouseMove = (event: MouseEvent) => {
      cancelAnimationFrame(frame)

      frame = requestAnimationFrame(() => {
        orb.style.transform =
          `translate3d(${event.clientX - 12}px, ${event.clientY - 12}px, 0)`
      })
    }

    window.addEventListener('mousemove', handleMouseMove)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      cancelAnimationFrame(frame)
    }
  }, [])

  return <div className="cursor-orb" ref={orbRef} aria-hidden="true" />
}

const navigation = [
  { label: 'Home', href: '#home' },
  { label: 'Ecosystem', href: '#ecosystem' },
  { label: 'Immersion', href: '#immersion' },
  { label: 'Live Projects', href: '#projects' },
  { label: 'Community', href: '#community' },
]

function App() {
  return (
    <main>
      <CursorOrb />

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />

      <header className="site-header">
        <a href="#home" className="brand">
          <span className="brand-mark">i.</span>
          <span>interact<span className="brand-light">up</span></span>
        </a>

        <nav className="desktop-nav" aria-label="Main navigation">
          {navigation.map((item) => (
            <a key={item.label} href={item.href}>
              {item.label}
            </a>
          ))}
        </nav>

        <a href="#contact" className="header-cta">
          Let's connect <ArrowUpRight size={16} />
        </a>

        <button className="mobile-menu" aria-label="Open navigation">
          <Menu size={23} />
        </button>
      </header>

      <section className="hero" id="home">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="eyebrow-dot" />
            A LIVING YOUTH ECOSYSTEM
          </div>

          <h1>
            Ideas grow
            <br />
            when <span>people</span>
            <br />
            connect.
          </h1>

          <p className="hero-description">
            A space where students, institutions, brands and communities
            come together to explore ideas, create opportunities and
            make things happen.
          </p>

          <div className="hero-actions">
            <a href="#ecosystem" className="primary-button">
              Explore the ecosystem <MoveUpRight size={17} />
            </a>

            <a href="#about" className="text-button">
              Discover InteractUp <ArrowDown size={16} />
            </a>
          </div>

          <div className="hero-footnote">
            <span className="footnote-line" />
            <span>Curiosity is where it begins.</span>
          </div>
        </div>

        <div className="hero-art" aria-label="Abstract editorial illustration">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />

          <div className="art-label label-top">
            <span>01 / CONNECT</span>
            <span>↗</span>
          </div>

          <div className="art-circle circle-large">
            <span className="circle-letter">i</span>
          </div>

          <div className="art-circle circle-small">
            <span>+</span>
          </div>

          <div className="art-square">
            <span>ideas<br />in motion</span>
          </div>

          <div className="art-label label-bottom">
            <span>PEOPLE · IDEAS · POSSIBILITIES</span>
          </div>
        </div>

        <div className="hero-index">
          <span>01</span>
          <span className="index-divider" />
          <span>05</span>
        </div>
      </section>

      <section className="intro-strip" id="about">
        <span className="strip-label">THE BIGGER PICTURE</span>
        <p>
          Not just a network. A place to discover what becomes possible
          when different perspectives meet.
        </p>
        <ArrowDown className="strip-arrow" size={20} />
      </section>

      <section className="destination-section" id="ecosystem">
        <span className="section-kicker">01 — DISCOVER</span>
        <h2>Explore the ecosystem.</h2>
        <p>Discover the initiatives and experiences that make up InteractUp.</p>
      </section>

      <section className="destination-section muted-section" id="immersion">
        <span className="section-kicker">02 — EXPERIENCE</span>
        <h2>University Immersion.</h2>
        <p>Explore the university immersion programme.</p>
      </section>

      <section className="destination-section" id="projects">
        <span className="section-kicker">03 — CREATE</span>
        <h2>Live Projects.</h2>
        <p>Discover the corporate live project opportunities.</p>
      </section>

      <section className="destination-section muted-section" id="community">
        <span className="section-kicker">04 — BELONG</span>
        <h2>Community.</h2>
        <p>Explore community activities, events and experiences.</p>
      </section>

      <footer className="site-footer" id="contact">
        <span>interactup.</span>
        <span>Ideas are better when shared.</span>
      </footer>
    </main>
  )
}

export default App
