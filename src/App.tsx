import Hero from './components/Hero'
import EcosystemConstellation from './components/EcosystemConstellation'
import PathwayCompass from './components/PathwayCompass'
import ImmersionEstimator from './components/ImmersionEstimator'
import { useEffect, useRef, useState } from 'react'
import Effects from './components/Effects'
import {
  ArrowDown,
  ArrowUpRight,
  Menu,
  MessageCircle
} from 'lucide-react'
import { FaInstagram, FaLinkedinIn } from 'react-icons/fa'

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
          `translate3d(${event.clientX - 7}px, ${event.clientY - 7}px, 0)`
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

function hideBrokenImage(event: { currentTarget: HTMLImageElement }) {
  event.currentTarget.style.visibility = 'hidden'
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <main>
      <CursorOrb />
      <Effects />

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />

      <header className="site-header">
        <a href="#home" className="brand">
          <span className="brand-mark">i.</span>
          <span>interact<span className="brand-light">up</span></span>
        </a>

        <nav
          className={`desktop-nav ${menuOpen ? 'open' : ''}`}
          aria-label="Main navigation"
        >
          {navigation.map((item) => (
            <a key={item.label} href={item.href} onClick={() => setMenuOpen(false)}>
              {item.label}
            </a>
          ))}
        </nav>

        <a href="#contact" className="header-cta">
          Let's connect <ArrowUpRight size={16} />
        </a>

        <button
          className="mobile-menu"
          aria-label="Open navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          <Menu size={23} />
        </button>
      </header>

      <Hero />

      <section className="intro-strip" id="about">
        <span className="strip-label">THE BIGGER PICTURE</span>
        <p>
          Not just a network. A place to discover what becomes possible
          when different perspectives meet.
        </p>
        <ArrowDown className="strip-arrow" size={20} />
      </section>

      <EcosystemConstellation />
      <PathwayCompass />

      <section className="destination-section muted-section" id="immersion">
        <span className="section-kicker">02 — EXPERIENCE</span>
        <h2>University Immersion.</h2>
        <p>
          A 2–7 day experiential learning programme in New Delhi,
          designed for university cohorts.
        </p>

        <ImmersionEstimator />
      </section>

      <section className="destination-section brand-section" id="brands">
        <div className="collab-decoration" aria-hidden="true">
          <span className="collab-bubble bubble-one" />
          <span className="collab-bubble bubble-two" />
          <span className="collab-bubble bubble-three" />
          <span className="collab-orbit">IDEAS × PEOPLE × IMPACT</span>
        </div>

        <div className="collab-content">
          <span className="section-kicker">03 — COLLABORATE</span>

          <h2>
            Make your brand
            <br />
            part of the <span>conversation.</span>
          </h2>

          <p>
            Connect with young audiences, explore institutional
            collaborations and create experiences that bring
            ideas and people together.
          </p>

          <div className="collab-tags">
            <span>Brand experiences</span>
            <span>Institutional connections</span>
            <span>Creative collaborations</span>
          </div>

          <a href="#contact" className="primary-button">
            Let's discuss a collaboration
            <ArrowUpRight size={17} />
          </a>
        </div>

        <div className="collab-side-note">
          <span>GOOD IDEAS</span>
          <span>GROW TOGETHER.</span>
        </div>
      </section>


      <section className="destination-section live-projects-section" id="projects">
        <div className="live-projects-intro">
          <span className="section-kicker">04 — LIVE PROJECTS / PAN-INDIA</span>

          <div className="live-projects-heading">
            <h2>
              Real work.
              <br />
              <span>Real-world impact.</span>
            </h2>

            <p>
              From field audits to youth research, we connect organisations
              with on-ground execution and meaningful student participation.
            </p>
          </div>

          <div className="live-projects-meta">
            <span>FIELD EXECUTION</span>
            <span>RESEARCH & INSIGHTS</span>
            <span>CORPORATE COLLABORATIONS</span>
          </div>
        </div>

        <div className="live-projects-grid">
          <article className="live-project-card project-featured">
            <span className="project-number">01 / AUDIT</span>
            <div className="project-visual project-visual-audit">
              <img
                src="/images/live-projects/mystery-audit.jpg" onError={hideBrokenImage}
                alt="Retail store experience audit"
              />
              <span className="project-image-label">FIELD NOTES / 01</span>
            </div>
            <h3>Mystery Audit</h3>
            <p>Understand customer experiences through structured store and branch audits.</p>
            <details className="project-details">
              <summary>
                Explore Track <ArrowUpRight size={15} />
              </summary>
              <div className="project-details-content">
                <p>
                  Evaluate customer experiences across stores and branches through
                  structured, on-ground observations.
                </p>

                <a
                  href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Mystery%20Audit%20project."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-enquiry-link"
                >
                  Enquire about this track <ArrowUpRight size={14} />
                </a>
              </div>
            </details>
          </article>

          <article className="live-project-card">
            <span className="project-number">02 / VERIFICATION</span>
            <div className="project-visual project-visual-assets">
              <img src="/images/live-projects/fixed-assets.jpg" onError={hideBrokenImage} alt="Fixed asset verification" />
              <span className="project-image-label">ASSET RECORDS / 02</span>
            </div>
            <h3>Fixed Asset Audit</h3>
            <p>Physical asset verification, tagging and reconciliation.</p>
            <details className="project-details">
              <summary>Explore Track <ArrowUpRight size={15} /></summary>
              <div className="project-details-content">
                <p>
                  Verify physical assets, record asset details, support tagging
                  and reconcile findings with existing records.
                </p>
                <a
                  href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Fixed%20Asset%20Audit%20project."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-enquiry-link"
                >
                  Enquire about this track <ArrowUpRight size={14} />
                </a>
              </div>
            </details>

          </article>

          <article className="live-project-card">
            <span className="project-number">03 / INVENTORY</span>
            <div className="project-visual project-visual-stock">
              <img src="/images/live-projects/stock-audit.jpg" onError={hideBrokenImage} alt="Warehouse inventory audit" />
              <span className="project-image-label">INVENTORY / 03</span>
            </div>
            <h3>Stock Audit</h3>
            <p>Warehouse and inventory verification through on-ground teams.</p>
            <details className="project-details">
              <summary>Explore Track <ArrowUpRight size={15} /></summary>
              <div className="project-details-content">
                <p>
                  Conduct inventory checks and warehouse verification to help
                  organisations understand stock accuracy.
                </p>
                <a
                  href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Stock%20Audit%20project."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-enquiry-link"
                >
                  Enquire about this track <ArrowUpRight size={14} />
                </a>
              </div>
            </details>
          </article>

          <article className="live-project-card project-featured">
            <span className="project-number">04 / RESEARCH</span>
            <div className="project-visual project-visual-research">
              <img src="/images/live-projects/market-research.jpg" onError={hideBrokenImage} alt="Market research fieldwork" />
              <span className="project-image-label">FIELD RESEARCH / 04</span>
            </div>
            <h3>Pan-India Market & Youth Research</h3>
            <p>Primary research, field surveys and insights into youth markets.</p>
            <details className="project-details">
              <summary>Explore Track <ArrowUpRight size={15} /></summary>
              <div className="project-details-content">
                <p>
                  Gather primary research through field surveys and understand
                  consumer and youth perspectives across markets.
                </p>
                <a
                  href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Pan-India%20Market%20and%20Youth%20Research%20project."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-enquiry-link"
                >
                  Enquire about this track <ArrowUpRight size={14} />
                </a>
              </div>
            </details>
          </article>

          <article className="live-project-card">
            <span className="project-number">05 / ACTIVATION</span>
            <div className="project-visual project-visual-campus">
              <img src="/images/live-projects/campus-activation.jpg" onError={hideBrokenImage} alt="Campus activation event" />
              <span className="project-image-label">CAMPUS CULTURE / 05</span>
            </div>
            <h3>Campus Activation & Youth Awareness</h3>
            <p>Campus brand launches, engagement and awareness campaigns.</p>

            <details className="project-details">
              <summary>Explore Track <ArrowUpRight size={15} /></summary>
              <div className="project-details-content">
                <p>
                  Support campus-based brand launches, student engagement
                  activities and awareness campaigns.
                </p>
                <a
                  href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Campus%20Activation%20and%20Youth%20Awareness%20project."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-enquiry-link"
                >
                  Enquire about this track <ArrowUpRight size={14} />
                </a>
              </div>
            </details>

          </article>

          <article className="live-project-card">
            <span className="project-number">06 / COLLABORATION</span>
            <div className="project-visual project-visual-corporate">
              <img src="/images/live-projects/corporate-collaboration.jpg" onError={hideBrokenImage} alt="Corporate collaboration" />
              <span className="project-image-label">COLLABORATION / 06</span>
            </div>
            <h3>Corporate Collaborations & Competitions</h3>
            <p>Managed corporate competitions, case leagues and collaborations.</p>

            <details className="project-details">
              <summary>Explore Track <ArrowUpRight size={15} /></summary>
              <div className="project-details-content">
                <p>
                  Enable organisations to collaborate through managed
                  competitions, case leagues and student engagement initiatives.
                </p>
                <a
                  href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Corporate%20Collaboration%20or%20Competition."
                  target="_blank"
                  rel="noopener noreferrer"
                  className="project-enquiry-link"
                >
                  Enquire about this track <ArrowUpRight size={14} />
                </a>
              </div>
            </details>

          </article>
        </div>

        <div className="live-projects-cta">
          <p>Have a project that needs real-world execution?</p>
          <a
            href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20discussing%20a%20project%20collaboration."
            target="_blank"
            rel="noopener noreferrer"
            className="primary-button"
          >
            Discuss a project
            <ArrowUpRight size={17} />
          </a>
        </div>

      </section>
      <section className="destination-section community-section" id="community">
        <div className="community-intro">
          <span className="section-kicker">05 — BELONG / COMMUNITY</span>

          <div className="community-heading">
            <h2>
              Find your people.
              <br />
              <span>Find your space.</span>
            </h2>
            <p>
              Discover spaces to connect, communicate, learn and grow
              alongside the InteractUp community.
            </p>
          </div>
        </div>

        <div className="community-grid">
          <article className="community-card community-card-featured">
            <span className="community-number">01 / CONNECTION</span>
            <div className="community-visual community-visual-one">
              <span>01</span>
            </div>
            <h3>Core Student Community</h3>
            <p>A student community centred on communication, participation and peer connection.</p>
            <a href="https://chat.whatsapp.com/HrgxdxPQEn9DAlp4PFH6d0" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">02 / COMMUNICATION</span>
            <div className="community-visual community-visual-two">
              <span>02</span>
            </div>
            <h3>Fluency & Weekend Sessions</h3>
            <p>Speaking and fluency practice through small-group sessions and weekend activities.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSfCyGthrh57KDbl2XT_Nc4DkMB6TRXofwdxdWgghfOvIvaNAw/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">03 / LEARNING</span>
            <div className="community-visual community-visual-three">
              <span>03</span>
            </div>
            <h3>Mind Nutrients</h3>
            <p>An initiative focused on learning, ideas and personal development.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSdMgxPpXSfm_bcM1-k07zxvt1ebTF9380SFG9hGs9sjRzjGEw/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card community-card-featured">
            <span className="community-number">04 / PERSONAL BRANDING</span>
            <div className="community-visual community-visual-four">
              <span>04</span>
            </div>
            <h3>LinkedIn Personal Branding</h3>
            <p>An initiative focused on professional presence and personal branding.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLScZCuHtlNmtVWwxVG78iW3CJaXpLPelIIygCR04JWJF6IbDqA/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">05 / IDEAS & INSIGHTS</span>
            <div className="community-visual community-visual-five">
              <span>05</span>
            </div>
            <h3>InspireTalk</h3>
            <p>A platform for sharing ideas, insights and professional experiences.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSeScSZcuZVs191TnoDtgXVewBNt3OhssblJOaF_JRnWg0Ch0g/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">06 / NETWORKING</span>
            <div className="community-visual community-visual-six">
              <span>06</span>
            </div>
            <h3>InteractUp Professionals</h3>
            <p>A professional connection and development initiative.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSfBtvqUCL3IMeqsqJI3f6cVTsBszD64mfEJLnI3u9aNQgnTiA/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>
        </div>
      </section>


<footer className="site-footer" id="contact">
  <div className="footer-brand">
    <h2>interactup.</h2>
    <p>Ideas are better when shared.</p>
    <span>Connect. Create. Collaborate.</span>
  </div>

  <div className="footer-socials">
    <a
      href="https://www.instagram.com/interactup"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Instagram"
    >
      <FaInstagram size={21} />
    </a>

    <a
      href="https://www.linkedin.com/company/interactup/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="LinkedIn"
    >
      <FaLinkedinIn size={21} />
    </a>

    <a
      href="https://chat.whatsapp.com/FZAlyr2REQGLSpGblhYFKz"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp Community"
    >
      <MessageCircle size={21} />
    </a>
  </div>

  <div className="footer-bottom">
    <span>© 2026 InteractUp. All rights reserved.</span>
    <span>Built around people and possibilities.</span>
  </div>
</footer>

    </main>
  )
}

export default App
