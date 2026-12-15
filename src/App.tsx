import Hero from './components/Hero'
import EcosystemConstellation from './components/EcosystemConstellation'
import PathwayCompass from './components/PathwayCompass'
import ImmersionEstimator from './components/ImmersionEstimator'
import InquirySection from './components/InquirySection'
import { dispatchInquiryPrefill } from './api/inquiries'
import { useEffect, useRef } from 'react'
import Effects from './components/Effects'
import Assistant from './components/Assistant'
import Navbar from './components/Navbar'
import Background from './components/Background'
import NumbersStrip from './components/NumbersStrip'
import StreakArena from './pages/StreakArena'
import SpeakerBooth from './pages/SpeakerBooth'
import Announcements from './pages/Announcements'
import ExploreCards from './pages/ExploreCards'
import { PUBLIC_PAGES, SECTION_PAGE } from './lib/pages'
import { useScrollSpy, scrollToSectionElement } from './hooks/useScrollSpy'
import AdminDashboard from './components/admin/AdminDashboard'
import TeamDashboard from './components/team/TeamDashboard'
import StaffLoginPage from './components/portal/StaffLoginPage'
import { AuthProvider } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import { useAuth } from './context/useAuth'
import {
  consumeHandledScroll,
  navigate,
  notifyScrollSpyProgrammatic,
  replaceHashSilently,
  useLocation,
} from './lib/router'
import ThemeToggle from './components/ThemeToggle'
import {
  ArrowDown,
  ArrowUpRight,
  Loader2,
  MessageCircle,
  ShieldAlert,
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

function hideBrokenImage(event: { currentTarget: HTMLImageElement }) {
  event.currentTarget.style.visibility = 'hidden'
}

function PublicWebsite({ page, hash }: { page: string; hash: string }) {
  const { activeSectionId } = useScrollSpy(page)
  const prevPageRef = useRef<string | null>(null)

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual'
    }
  }, [])

  useEffect(() => {
    // Older links such as "/#projects" or "/?role=..." go to their new page.
    const { pathname, search } = window.location
    const currentHash = window.location.hash
    if (pathname === '/') {
      const target = search.includes('role=') ? '/ecosystem' : SECTION_PAGE[currentHash.slice(1)]
      if (target && target !== '/') {
        prevPageRef.current = target
        navigate(`${target}${search}${currentHash}`, { replace: true })
        return
      }
      if (!currentHash) {
        replaceHashSilently('home')
      }
    }

    const pageChanged = prevPageRef.current !== page
    prevPageRef.current = page

    // Same-page link clicks already started smooth scrolling in Effects.tsx.
    if (consumeHandledScroll() && !pageChanged) {
      return
    }

    const targetId = (currentHash || hash).replace(/^#/, '')
    if (targetId) {
      notifyScrollSpyProgrammatic(targetId)
    }

    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const behavior: ScrollBehavior = pageChanged || calm ? 'instant' : 'smooth'
    scrollToSectionElement(targetId, behavior)
  }, [page, hash])

  return (
    <main>
      <CursorOrb />
      <Effects page={page} />
      <Assistant page={page} activeSectionId={activeSectionId} />
      <div className="scroll-progress" aria-hidden="true" />
      <Background />

      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />
      <div className="ambient ambient-three" />

      <Navbar activeSectionId={activeSectionId} />

      {page === '/' && (
        <>
          <Hero />

          <NumbersStrip />

          <section className="intro-strip" id="about">
            <span className="strip-label">THE BIGGER PICTURE</span>
            <p>
              Not just a network. A place to discover what becomes possible
              when different perspectives meet.
            </p>
            <ArrowDown className="strip-arrow" size={20} />
          </section>

          <ExploreCards />
        </>
      )}

      {page === '/ecosystem' && (
        <>
          <EcosystemConstellation />
          <PathwayCompass />
        </>
      )}

      {page === '/immersion' && (
      <section className="destination-section muted-section" id="immersion">
        <span className="section-kicker">EXPERIENCE</span>
        <h2>University Immersion.</h2>
        <p>
          A 2–7 day experiential learning programme in New Delhi,
          designed for university cohorts.
        </p>

        <ImmersionEstimator />
      </section>
      )}

      {page === '/projects' && (
        <>
      <section className="destination-section live-projects-section" id="projects">
        <div className="live-projects-intro">
          <span className="section-kicker">LIVE PROJECTS / PAN-INDIA</span>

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
            <span className="project-number">AUDIT</span>
            <div className="project-visual project-visual-audit">
              <img
                src="/images/live-projects/mystery-audit.jpg" onError={hideBrokenImage}
                alt="Retail store experience audit"
              />
              <span className="project-image-label">FIELD NOTES</span>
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

                <div className="project-enquiry-actions">
                  <a
                    href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Mystery%20Audit%20project."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="project-enquiry-link"
                  >
                    Enquire on WhatsApp <ArrowUpRight size={14} />
                  </a>
                  <a
                    href="#contact"
                    className="project-enquiry-link"
                    onClick={() =>
                      dispatchInquiryPrefill({
                        inquiryType: 'live_project',
                        audienceRole: 'brand',
                        trackSlug: 'mystery-audit',
                        sourceSection: 'projects',
                        subject: 'Live Project enquiry: Mystery Audit',
                      })
                    }
                  >
                    Submit project brief <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </details>
          </article>

          <article className="live-project-card">
            <span className="project-number">VERIFICATION</span>
            <div className="project-visual project-visual-assets">
              <img src="/images/live-projects/fixed-assets.jpg" onError={hideBrokenImage} alt="Fixed asset verification" />
              <span className="project-image-label">ASSET RECORDS</span>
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
                <div className="project-enquiry-actions">
                  <a
                    href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Fixed%20Asset%20Audit%20project."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="project-enquiry-link"
                  >
                    Enquire on WhatsApp <ArrowUpRight size={14} />
                  </a>
                  <a
                    href="#contact"
                    className="project-enquiry-link"
                    onClick={() =>
                      dispatchInquiryPrefill({
                        inquiryType: 'live_project',
                        audienceRole: 'brand',
                        trackSlug: 'fixed-asset-audit',
                        sourceSection: 'projects',
                        subject: 'Live Project enquiry: Fixed Asset Audit',
                      })
                    }
                  >
                    Submit project brief <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </details>

          </article>

          <article className="live-project-card">
            <span className="project-number">INVENTORY</span>
            <div className="project-visual project-visual-stock">
              <img src="/images/live-projects/stock-audit.jpg" onError={hideBrokenImage} alt="Warehouse inventory audit" />
              <span className="project-image-label">INVENTORY</span>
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
                <div className="project-enquiry-actions">
                  <a
                    href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Stock%20Audit%20project."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="project-enquiry-link"
                  >
                    Enquire on WhatsApp <ArrowUpRight size={14} />
                  </a>
                  <a
                    href="#contact"
                    className="project-enquiry-link"
                    onClick={() =>
                      dispatchInquiryPrefill({
                        inquiryType: 'live_project',
                        audienceRole: 'brand',
                        trackSlug: 'stock-audit',
                        sourceSection: 'projects',
                        subject: 'Live Project enquiry: Stock Audit',
                      })
                    }
                  >
                    Submit project brief <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </details>
          </article>

          <article className="live-project-card project-featured">
            <span className="project-number">RESEARCH</span>
            <div className="project-visual project-visual-research">
              <img src="/images/live-projects/market-research.jpg" onError={hideBrokenImage} alt="Market research fieldwork" />
              <span className="project-image-label">FIELD RESEARCH</span>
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
                <div className="project-enquiry-actions">
                  <a
                    href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Pan-India%20Market%20and%20Youth%20Research%20project."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="project-enquiry-link"
                  >
                    Enquire on WhatsApp <ArrowUpRight size={14} />
                  </a>
                  <a
                    href="#contact"
                    className="project-enquiry-link"
                    onClick={() =>
                      dispatchInquiryPrefill({
                        inquiryType: 'live_project',
                        audienceRole: 'brand',
                        trackSlug: 'market-youth-research',
                        sourceSection: 'projects',
                        subject: 'Live Project enquiry: Pan-India Market & Youth Research',
                      })
                    }
                  >
                    Submit project brief <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </details>
          </article>

          <article className="live-project-card">
            <span className="project-number">ACTIVATION</span>
            <div className="project-visual project-visual-campus">
              <img src="/images/live-projects/campus-activation.jpg" onError={hideBrokenImage} alt="Campus activation event" />
              <span className="project-image-label">CAMPUS CULTURE</span>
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
                <div className="project-enquiry-actions">
                  <a
                    href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Campus%20Activation%20and%20Youth%20Awareness%20project."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="project-enquiry-link"
                  >
                    Enquire on WhatsApp <ArrowUpRight size={14} />
                  </a>
                  <a
                    href="#contact"
                    className="project-enquiry-link"
                    onClick={() =>
                      dispatchInquiryPrefill({
                        inquiryType: 'live_project',
                        audienceRole: 'brand',
                        trackSlug: 'campus-activation',
                        sourceSection: 'projects',
                        subject: 'Live Project enquiry: Campus Activation & Youth Awareness',
                      })
                    }
                  >
                    Submit project brief <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </details>

          </article>

          <article className="live-project-card">
            <span className="project-number">COLLABORATION</span>
            <div className="project-visual project-visual-corporate">
              <img src="/images/live-projects/corporate-collaboration.jpg" onError={hideBrokenImage} alt="Corporate collaboration" />
              <span className="project-image-label">COLLABORATION</span>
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
                <div className="project-enquiry-actions">
                  <a
                    href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20a%20Corporate%20Collaboration%20or%20Competition."
                    target="_blank"
                    rel="noopener noreferrer"
                    className="project-enquiry-link"
                  >
                    Enquire on WhatsApp <ArrowUpRight size={14} />
                  </a>
                  <a
                    href="#contact"
                    className="project-enquiry-link"
                    onClick={() =>
                      dispatchInquiryPrefill({
                        inquiryType: 'live_project',
                        audienceRole: 'brand',
                        trackSlug: 'corporate-collaborations',
                        sourceSection: 'projects',
                        subject: 'Live Project enquiry: Corporate Collaborations & Competitions',
                      })
                    }
                  >
                    Submit project brief <ArrowUpRight size={14} />
                  </a>
                </div>
              </div>
            </details>

          </article>
        </div>

        <div className="live-projects-cta">
          <p>Have a project that needs real-world execution?</p>
          <div className="live-projects-cta-actions">
            <a
              href="https://wa.me/917893529835?text=Hello%20InteractUp!%20I%20am%20interested%20in%20discussing%20a%20project%20collaboration."
              target="_blank"
              rel="noopener noreferrer"
              className="primary-button"
            >
              Discuss via WhatsApp
              <ArrowUpRight size={17} />
            </a>
            <a
              href="#contact"
              className="inquiry-secondary-btn"
              onClick={() =>
                dispatchInquiryPrefill({
                  inquiryType: 'live_project',
                  audienceRole: 'brand',
                  trackSlug: 'mystery-audit',
                  sourceSection: 'projects',
                  subject: 'Live Project execution enquiry',
                })
              }
            >
              Submit project brief
              <ArrowUpRight size={16} />
            </a>
          </div>
        </div>

      </section>

      <section className="destination-section brand-section" id="brands">
        <div className="collab-decoration" aria-hidden="true">
          <span className="collab-bubble bubble-one" />
          <span className="collab-bubble bubble-two" />
          <span className="collab-bubble bubble-three" />
          <span className="collab-orbit">IDEAS × PEOPLE × IMPACT</span>
        </div>

        <div className="collab-content">
          <span className="section-kicker">COLLABORATE</span>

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

          <a
            href="#contact"
            className="primary-button"
            onClick={() =>
              dispatchInquiryPrefill({
                inquiryType: 'brand_collaboration',
                audienceRole: 'brand',
                sourceSection: 'brands',
                subject: 'Brand or institutional collaboration enquiry',
              })
            }
          >
            Let's discuss a collaboration
            <ArrowUpRight size={17} />
          </a>
        </div>

        <div className="collab-side-note">
          <span>GOOD IDEAS</span>
          <span>GROW TOGETHER.</span>
        </div>
      </section>
        </>
      )}

      {page === '/community' && (
      <section className="destination-section community-section" id="community">
        <div className="community-intro">
          <span className="section-kicker">BELONG / COMMUNITY</span>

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
            <span className="community-number">CONNECTION</span>
            <h3>Core Student Community</h3>
            <p>A student community centred on communication, participation and peer connection.</p>
            <a href="https://chat.whatsapp.com/HrgxdxPQEn9DAlp4PFH6d0" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">COMMUNICATION</span>
            <h3>Fluency & Weekend Sessions</h3>
            <p>Speaking and fluency practice through small-group sessions and weekend activities.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSfCyGthrh57KDbl2XT_Nc4DkMB6TRXofwdxdWgghfOvIvaNAw/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">LEARNING</span>
            <h3>Mind Nutrients</h3>
            <p>An initiative focused on learning, ideas and personal development.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSdMgxPpXSfm_bcM1-k07zxvt1ebTF9380SFG9hGs9sjRzjGEw/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card community-card-featured">
            <span className="community-number">PERSONAL BRANDING</span>
            <h3>LinkedIn Personal Branding</h3>
            <p>An initiative focused on professional presence and personal branding.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLScZCuHtlNmtVWwxVG78iW3CJaXpLPelIIygCR04JWJF6IbDqA/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">IDEAS & INSIGHTS</span>
            <h3>InspireTalk</h3>
            <p>A platform for sharing ideas, insights and professional experiences.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSeScSZcuZVs191TnoDtgXVewBNt3OhssblJOaF_JRnWg0Ch0g/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>

          <article className="community-card">
            <span className="community-number">NETWORKING</span>
            <h3>InteractUp Professionals</h3>
            <p>A professional connection and development initiative.</p>
            <a href="https://docs.google.com/forms/d/e/1FAIpQLSfBtvqUCL3IMeqsqJI3f6cVTsBszD64mfEJLnI3u9aNQgnTiA/viewform" target="_blank" rel="noopener noreferrer" className="community-explore-link">
              Explore activity <ArrowUpRight size={15} />
            </a>
          </article>
        </div>
      </section>
      )}

      {page === '/booth' && <SpeakerBooth />}
      {page === '/streak' && <StreakArena />}
      {page === '/announcements' && <Announcements />}

      <InquirySection />

<footer className="site-footer">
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

function PortalLoadingView({ message }: { message: string }) {
  return (
    <div className="portal-root">
      <div className="portal-login-page">
        <div className="portal-empty" style={{ minWidth: 280 }}>
          <Loader2 size={24} className="animate-spin" />
          <span>{message}</span>
        </div>
      </div>
    </div>
  )
}

function RedirectingRoute({ to, message }: { to: string; message: string }) {
  useEffect(() => {
    navigate(to, { replace: true })
  }, [to])

  return <PortalLoadingView message={message} />
}

function PortalForbiddenView({ requiredPortal }: { requiredPortal: 'admin' | 'team' }) {
  const { signOut } = useAuth()
  const isAdminRequired = requiredPortal === 'admin'

  return (
    <div className="portal-root">
      <div className="portal-login-page">
        <div className="portal-login-theme-corner">
          <ThemeToggle className="portal-theme-toggle" showTitle />
        </div>
        <div className="portal-login-card">
          <div className="portal-brand-row">
            <span className="portal-pill-badge">
              <ShieldAlert size={13} />
              403 Forbidden
            </span>
          </div>
          <h1>
            {isAdminRequired
              ? 'Administrator access required.'
              : 'Team Coordinator access required.'}
          </h1>
          <p className="portal-login-subtitle">
            {isAdminRequired
              ? 'Your signed-in team account does not have Administrator permissions to access this route.'
              : 'Administrator accounts cannot access the Team Portal. Use the Admin Dashboard or sign in with a Team Coordinator account.'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="portal-btn portal-btn-primary"
              onClick={() =>
                navigate(isAdminRequired ? '/team/dashboard' : '/admin', { replace: true })
              }
            >
              {isAdminRequired ? 'Open Team Dashboard' : 'Open Admin Dashboard'}
            </button>
            <button
              type="button"
              className="portal-btn portal-btn-secondary"
              onClick={() => {
                void signOut().then(() =>
                  navigate(isAdminRequired ? '/admin/login' : '/team/login', {
                    replace: true,
                  }),
                )
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function PortalRoutes({ pathname }: { pathname: string }) {
  const { user, initializing } = useAuth()

  if (initializing) {
    return <PortalLoadingView message="Verifying staff session..." />
  }

  if (pathname === '/admin/login') {
    if (user?.role === 'admin') {
      return <RedirectingRoute to="/admin" message="Entering Admin Dashboard..." />
    }
    return <StaffLoginPage key="admin" portal="admin" />
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    if (!user) {
      return <RedirectingRoute to="/admin/login" message="Redirecting to Admin Login..." />
    }
    if (user.role !== 'admin') {
      return <PortalForbiddenView requiredPortal="admin" />
    }
    return <AdminDashboard />
  }

  if (pathname === '/team/login') {
    if (user?.role === 'coordinator') {
      return <RedirectingRoute to="/team/dashboard" message="Entering Team Dashboard..." />
    }
    return <StaffLoginPage key="team" portal="team" />
  }

  if (pathname === '/team' || pathname === '/team/dashboard' || pathname.startsWith('/team/')) {
    if (!user) {
      return <RedirectingRoute to="/team/login" message="Redirecting to Team Login..." />
    }
    if (user.role !== 'coordinator') {
      return <PortalForbiddenView requiredPortal="team" />
    }
    return <TeamDashboard />
  }

  return (
    <div className="portal-root">
      <div className="portal-login-page">
        <div className="portal-login-theme-corner">
          <ThemeToggle className="portal-theme-toggle" showTitle />
        </div>
        <div className="portal-login-card">
          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            404 NOT FOUND
          </span>
          <h1>Page not found.</h1>
          <p className="portal-login-subtitle">
            The requested route does not exist on InteractUp Nexus.
          </p>
          <button
            type="button"
            className="portal-btn portal-btn-primary"
            onClick={() => navigate('/', { replace: true })}
          >
            Return to Homepage
          </button>
        </div>
      </div>
    </div>
  )
}

function App() {
  const { pathname, hash } = useLocation()

  return (
    <ThemeProvider>
      {PUBLIC_PAGES.includes(pathname) ? (
        <PublicWebsite page={pathname} hash={hash} />
      ) : (
        <AuthProvider>
          <PortalRoutes pathname={pathname} />
        </AuthProvider>
      )}
    </ThemeProvider>
  )
}

export default App
