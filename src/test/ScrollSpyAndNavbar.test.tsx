import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Navbar from '../components/Navbar'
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

  it('links to every page, marks the current one and exposes no admin links', () => {
    render(<Navbar />)

    expect(screen.getByRole('link', { name: /team login/i })).toHaveAttribute('href', '/team/login')
    expect(screen.getByRole('link', { name: /streak arena/i })).toHaveAttribute('href', '/streak')
    const hrefs = screen.getAllByRole('link').map((a) => a.getAttribute('href') ?? '')
    expect(hrefs.some((href) => href.includes('/admin'))).toBe(false)

    act(() => navigate('/projects'))
    expect(screen.getByRole('link', { name: /live projects/i })).toHaveClass('active')
  })

  it('keeps the streak after a loss', async () => {
    render(<StreakArena />)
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
})
