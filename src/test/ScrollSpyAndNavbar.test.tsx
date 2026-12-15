import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import Navbar from '../components/Navbar'
import AdminAnnouncementsPanel from '../components/admin/AdminAnnouncementsPanel'
import Announcements from '../pages/Announcements'
import StreakArena from '../pages/StreakArena'
import { navigate } from '../lib/router'

describe('Multi-page navigation, Home URL sync, and new pages', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    Element.prototype.scrollIntoView = vi.fn()
    window.scrollTo = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('links to every page including Speaker Booth and Home /#home, marks active, and exposes no admin links', async () => {
    const user = userEvent.setup()
    render(<Navbar />)

    expect(screen.getByRole('link', { name: /interactup home/i })).toHaveAttribute('href', '/#home')
    expect(screen.getByRole('link', { name: /^home$/i })).toHaveAttribute('href', '/#home')
    expect(screen.getByRole('link', { name: /speaker booth/i })).toHaveAttribute('href', '/booth')
    expect(screen.getByRole('link', { name: /team login/i })).toHaveAttribute('href', '/team/login')
    expect(screen.getByRole('link', { name: /streak arena/i })).toHaveAttribute('href', '/streak')
    expect(screen.getAllByRole('button', { name: /switch to dark theme/i })).toHaveLength(1)

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.some((href) => href.includes('/admin'))).toBe(false)

    act(() => navigate('/projects'))
    expect(screen.getByRole('link', { name: /live projects/i })).toHaveClass('active')

    act(() => navigate('/booth'))
    expect(screen.getByRole('link', { name: /speaker booth/i })).toHaveClass('active')

    const caret = screen.getByRole('button', { name: /more in ecosystem/i })
    expect(caret).toHaveAttribute('aria-expanded', 'false')
    await user.click(caret)
    expect(caret).toHaveAttribute('aria-expanded', 'true')

    const burger = document.querySelector('button[aria-label="Menu"]')
    expect(burger).not.toBeNull()
    expect(burger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(burger!)
    expect(burger).toHaveAttribute('aria-expanded', 'true')
    expect(document.querySelector('.nav-links')).toHaveClass('open')
  })

  it('synchronizes / to /#home, avoids duplicate history on Home clicks, and handles scroll & Back/Forward', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input)
      if (url.endsWith('/api/v1/ecosystem/initiatives')) {
        return Promise.resolve(
          new Response(JSON.stringify({ pillars: [], total_initiatives: 0, initiatives: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      if (url.endsWith('/api/v1/projects/tracks')) {
        return Promise.resolve(
          new Response(JSON.stringify({ total_tracks: 0, tracks: [] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })

    let observerCallback: IntersectionObserverCallback | null = null
    class SpyIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCallback = cb
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', SpyIntersectionObserver)

    const pushSpy = vi.spyOn(window.history, 'pushState')
    const user = userEvent.setup()

    render(<App />)

    // Initial visit to "/" immediately syncs URL to "/#home" via replaceState (no pushState)
    await waitFor(() => {
      expect(window.location.pathname).toBe('/')
      expect(window.location.hash).toBe('#home')
    })
    expect(pushSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: /^home$/i })).toHaveClass('active')

    // Clicking Home when already on /#home does not create a duplicate history entry
    await user.click(screen.getByRole('link', { name: /^home$/i }))
    expect(window.location.hash).toBe('#home')
    expect(pushSpy).not.toHaveBeenCalled()

    // Clicking "Let's connect" navigates to /#contact
    await user.click(screen.getByRole('link', { name: /let's connect/i }))
    expect(window.location.hash).toBe('#contact')
    expect(pushSpy).toHaveBeenCalledTimes(1)

    // Clicking Home from /#contact returns to /#home and scrolls to top
    await user.click(screen.getByRole('link', { name: /^home$/i }))
    expect(window.location.hash).toBe('#home')
    expect(pushSpy).toHaveBeenCalledTimes(2)

    // Simulating manual user scroll into #about updates hash via replaceState after debounce
    const aboutEl = document.getElementById('about')!
    const homeEl = document.getElementById('home')!
    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 900 })
    act(() => {
      window.dispatchEvent(new Event('wheel'))
      observerCallback?.(
        [
          {
            target: homeEl,
            isIntersecting: false,
            intersectionRect: { height: 0 } as DOMRectReadOnly,
            boundingClientRect: { top: -800 } as DOMRectReadOnly,
          } as unknown as IntersectionObserverEntry,
          {
            target: aboutEl,
            isIntersecting: true,
            intersectionRect: { height: 420 } as DOMRectReadOnly,
            boundingClientRect: { top: 90 } as DOMRectReadOnly,
          } as unknown as IntersectionObserverEntry,
        ],
        {} as IntersectionObserver,
      )
    })

    await waitFor(() => {
      expect(window.location.hash).toBe('#about')
    })

    // Scrolling back to top returns hash to #home
    Object.defineProperty(window, 'scrollY', { configurable: true, writable: true, value: 0 })
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
    await waitFor(() => {
      expect(window.location.hash).toBe('#home')
    })

    // Browser Back popstate to #contact triggers scrollIntoView, and Forward to #home scrolls back to top
    window.history.replaceState(null, '', '/#contact')
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => {
      expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
    })

    vi.mocked(window.scrollTo).mockClear()
    window.history.replaceState(null, '', '/#home')
    act(() => {
      window.dispatchEvent(new PopStateEvent('popstate'))
    })
    await waitFor(() => {
      expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
    })
  })

  it('keeps the streak after a loss and exposes progressbar ARIA bounds', async () => {
    render(<StreakArena />)
    const progressbar = screen.getByRole('progressbar', { name: /progress to next level/i })
    expect(progressbar).toHaveAttribute('aria-valuemin', '0')
    expect(progressbar).toHaveAttribute('aria-valuemax', '100')

    const win = screen.getByRole('button', { name: /win match/i })
    await userEvent.click(win)
    await userEvent.click(win)
    await userEvent.click(win)
    await userEvent.click(screen.getByRole('button', { name: /lose match/i }))
    expect(screen.getByText('Current level').nextElementSibling).toHaveTextContent('Level 1')
    expect(screen.getByText('Win streak').nextElementSibling).toHaveTextContent('3')
  })

  it('shows the empty state while the backend has no announcements', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 404 }))
    render(<Announcements />)
    expect(await screen.findByText('No announcements yet')).toBeInTheDocument()
  })

  it('confirms announcement deletion with ConfirmDialog instead of window.confirm', async () => {
    let deleted = false
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url.endsWith('/api/v1/announcements')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              announcements: deleted
                ? []
                : [{ id: 7, title: 'Orientation Week', body: 'Welcome cohort', created_at: '2026-12-15T09:00:00Z' }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      if (url.endsWith('/api/v1/admin/announcements/7') && init?.method === 'DELETE') {
        deleted = true
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const confirmSpy = vi.spyOn(window, 'confirm')
    const user = userEvent.setup()
    render(<AdminAnnouncementsPanel />)

    expect(await screen.findByText('Orientation Week')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^delete$/i }))

    expect(confirmSpy).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /delete announcement/i }))

    await waitFor(() => {
      expect(screen.queryByText('Orientation Week')).not.toBeInTheDocument()
    })
  })
})
