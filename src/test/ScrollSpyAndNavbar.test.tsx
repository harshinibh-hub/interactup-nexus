import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Navbar from '../components/Navbar'
import { LANDING_SECTIONS } from '../hooks/useScrollSpy'

type ObserverCallback = IntersectionObserverCallback

describe('Scrollspy URL synchronization and Navbar integration', () => {
  let latestCallback: ObserverCallback | null = null
  let observedElements: Element[] = []
  let disconnectSpy = vi.fn()

  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    document.body.innerHTML = ''
    disconnectSpy = vi.fn()
    observedElements = []
    latestCallback = null

    class TestIntersectionObserver {
      constructor(cb: ObserverCallback) {
        latestCallback = cb
      }
      observe(el: Element) {
        observedElements.push(el)
      }
      unobserve() {}
      disconnect() {
        disconnectSpy()
      }
    }

    vi.stubGlobal('IntersectionObserver', TestIntersectionObserver)
    Object.defineProperty(window, 'scrollY', { value: 400, writable: true, configurable: true })
    Element.prototype.scrollIntoView = vi.fn()
    window.scrollTo = vi.fn()

    // Create landing page section elements matching App.tsx
    for (const section of LANDING_SECTIONS) {
      const el = document.createElement('section')
      el.id = section.id
      el.getBoundingClientRect = () =>
        ({
          top: 90,
          bottom: 500,
          left: 0,
          right: 1000,
          width: 1000,
          height: 410,
          x: 0,
          y: 90,
          toJSON: () => ({}),
        }) as DOMRect
      document.body.appendChild(el)
    }
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders Team Login icon in Navbar right corner and exposes zero admin links', () => {
    render(<Navbar />)

    const teamLink = screen.getByRole('link', { name: /team login/i })
    expect(teamLink).toHaveAttribute('href', '/team/login')

    const links = screen.getAllByRole('link')
    expect(links.some((a) => a.getAttribute('href')?.includes('/admin'))).toBe(false)
  })

  it('updates URL hash via replaceState and active navbar item when scrolling between sections', async () => {
    vi.useFakeTimers()
    window.history.replaceState(null, '', '/?role=student&goal=communication&bandwidth=medium')

    const replaceSpy = vi.spyOn(window.history, 'replaceState')
    const pushSpy = vi.spyOn(window.history, 'pushState')

    const { unmount } = render(<Navbar />)
    expect(observedElements.map((e) => e.id)).toEqual(LANDING_SECTIONS.map((s) => s.id))

    const projectsEl = document.getElementById('projects')!
    const homeEl = document.getElementById('home')!

    act(() => {
      latestCallback?.(
        [
          {
            target: homeEl,
            isIntersecting: false,
            intersectionRatio: 0,
            intersectionRect: { height: 0 } as DOMRectReadOnly,
            boundingClientRect: { top: -600, bottom: -100 } as DOMRectReadOnly,
            rootBounds: null,
            time: 10,
          } as IntersectionObserverEntry,
          {
            target: projectsEl,
            isIntersecting: true,
            intersectionRatio: 0.75,
            intersectionRect: { height: 420 } as DOMRectReadOnly,
            boundingClientRect: { top: 88, bottom: 508 } as DOMRectReadOnly,
            rootBounds: null,
            time: 10,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      )
      vi.advanceTimersByTime(150)
    })

    expect(window.location.hash).toBe('#projects')
    // Preserves PathwayCompass query params and uses replaceState (no extra history entries)
    expect(window.location.search).toBe('?role=student&goal=communication&bandwidth=medium')
    expect(replaceSpy).toHaveBeenCalled()
    expect(pushSpy).not.toHaveBeenCalled()

    const projectsNav = screen.getByRole('link', { name: /live projects/i })
    expect(projectsNav).toHaveClass('active')

    // Scrolling into #pathway-compass updates URL to #pathway-compass and keeps Ecosystem nav active
    const pathwayEl = document.getElementById('pathway-compass')!
    act(() => {
      latestCallback?.(
        [
          {
            target: projectsEl,
            isIntersecting: false,
            intersectionRatio: 0,
            intersectionRect: { height: 0 } as DOMRectReadOnly,
            boundingClientRect: { top: 900, bottom: 1300 } as DOMRectReadOnly,
            rootBounds: null,
            time: 20,
          } as IntersectionObserverEntry,
          {
            target: pathwayEl,
            isIntersecting: true,
            intersectionRatio: 0.8,
            intersectionRect: { height: 450 } as DOMRectReadOnly,
            boundingClientRect: { top: 90, bottom: 540 } as DOMRectReadOnly,
            rootBounds: null,
            time: 20,
          } as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      )
      vi.advanceTimersByTime(150)
    })

    expect(window.location.hash).toBe('#pathway-compass')
    expect(screen.getByRole('link', { name: 'Ecosystem' })).toHaveClass('active')

    unmount()
    expect(disconnectSpy).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('supports direct hash URLs, navbar click active updates, mobile menu, and popstate back/forward', async () => {
    window.history.replaceState(null, '', '/#immersion')
    const user = userEvent.setup()

    render(<Navbar />)

    expect(screen.getByRole('link', { name: /immersion/i })).toHaveClass('active')

    // Mobile drawer toggle opens and clicking Community updates active state
    const menuBtn = screen.getByLabelText('Menu')
    await user.click(menuBtn)
    expect(menuBtn).toHaveAttribute('aria-expanded', 'true')

    const communityLink = screen.getByRole('link', { name: /community/i })
    await user.click(communityLink)
    expect(communityLink).toHaveClass('active')
    expect(menuBtn).toHaveAttribute('aria-expanded', 'false')

    // Browser Back / popstate to #ecosystem
    act(() => {
      window.history.replaceState(null, '', '/#ecosystem')
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    expect(screen.getByRole('link', { name: 'Ecosystem' })).toHaveClass('active')
  })
})
