import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Navbar from '../components/Navbar'
import AdminAnnouncementsPanel from '../components/admin/AdminAnnouncementsPanel'
import Announcements from '../pages/Announcements'
import StreakArena from '../pages/StreakArena'
import { navigate } from '../lib/router'

describe('Multi-page navigation and new pages', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('links to every page, marks the current one, toggles dropdown/menu cleanly, and exposes no admin links', async () => {
    const user = userEvent.setup()
    render(<Navbar />)

    expect(screen.getByRole('link', { name: /team login/i })).toHaveAttribute('href', '/team/login')
    expect(screen.getByRole('link', { name: /streak arena/i })).toHaveAttribute('href', '/streak')
    expect(screen.getAllByRole('button', { name: /switch to dark theme/i })).toHaveLength(1)

    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.some((href) => href.includes('/admin'))).toBe(false)

    act(() => navigate('/projects'))
    expect(screen.getByRole('link', { name: /live projects/i })).toHaveClass('active')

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
