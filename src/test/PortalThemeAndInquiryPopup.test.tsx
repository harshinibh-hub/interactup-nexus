import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { clearInMemoryAuth } from '../api/auth'

function jsonResponse(body: unknown, status = 200) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
}

function mockPortalBackend() {
  let inquiryStatus = 'new'

  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input)

    if (url.endsWith('/api/v1/ecosystem/initiatives')) {
      return jsonResponse({ pillars: [], total_initiatives: 0, initiatives: [] })
    }
    if (url.endsWith('/api/v1/projects/tracks')) {
      return jsonResponse({ total_tracks: 0, tracks: [] })
    }
    if (url.endsWith('/api/v1/auth/login') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body)) as { portal: string; email: string }
      const isAdmin = body.portal === 'admin'
      return jsonResponse({
        access_token: isAdmin ? 'admin-jwt' : 'team-jwt',
        refresh_token: null,
        token_type: 'bearer',
        expires_in_seconds: 900,
        csrf_token: isAdmin ? 'csrf-admin' : 'csrf-team',
        user: {
          public_id: isAdmin ? 'admin-1' : 'team-1',
          email: body.email,
          full_name: isAdmin ? 'Primary Admin' : 'Team Coordinator',
          role: isAdmin ? 'admin' : 'coordinator',
          is_active: true,
          last_login_at_utc: '2026-12-15T09:00:00Z',
          permissions: [],
        },
      })
    }
    if (url.endsWith('/api/v1/admin/overview')) {
      return jsonResponse({
        total_inquiries: 1,
        new_inquiries: inquiryStatus === 'new' ? 1 : 0,
        in_progress_inquiries: inquiryStatus === 'in_review' ? 1 : 0,
        resolved_inquiries: 0,
        archived_inquiries: 0,
        status_breakdown: { [inquiryStatus]: 1 },
        total_initiatives: 14,
        active_initiatives: 14,
        total_tracks: 6,
        active_tracks: 6,
        total_staff: 2,
        active_staff: 2,
        recent_inquiries: [
          {
            public_id: 'inq-long-1',
            reference_code: 'IU-2026-POP001',
            inquiry_type: 'general',
            audience_role: 'student',
            full_name: 'Aarav Mehta',
            email: 'aarav@example.com',
            organization_name: 'InteractUp Partner College',
            subject: 'Very long inquiry subject for popup positioning and scroll verification',
            status: inquiryStatus,
            source_section: 'contact',
            assigned_to_user_public_id: null,
            assigned_to_user_name: null,
            assigned_to_user_email: null,
            created_at_utc: '2026-12-15T08:00:00Z',
            updated_at_utc: '2026-12-15T08:00:00Z',
          },
        ],
      })
    }
    if (url.endsWith('/api/v1/admin/staff')) {
      return jsonResponse([
        {
          public_id: 'admin-1',
          email: 'admin@interactup.in',
          full_name: 'Primary Admin',
          role: 'admin',
          is_active: true,
          failed_login_attempts: 0,
          locked_until_utc: null,
          last_login_at_utc: '2026-12-15T09:00:00Z',
          created_at_utc: '2026-12-14T08:00:00Z',
          updated_at_utc: '2026-12-15T09:00:00Z',
        },
      ])
    }
    if (url.includes('/api/v1/admin/inquiries/inq-long-1') && init?.method === 'PATCH') {
      inquiryStatus = 'in_review'
      return jsonResponse({
        public_id: 'inq-long-1',
        reference_code: 'IU-2026-POP001',
        inquiry_type: 'general',
        audience_role: 'student',
        full_name: 'Aarav Mehta',
        email: 'aarav@example.com',
        organization_name: 'InteractUp Partner College',
        subject: 'Very long inquiry subject for popup positioning and scroll verification',
        status: 'in_review',
        source_section: 'contact',
        assigned_to_user_public_id: null,
        assigned_to_user_name: null,
        assigned_to_user_email: null,
        created_at_utc: '2026-12-15T08:00:00Z',
        updated_at_utc: '2026-12-15T09:10:00Z',
        phone: '+91 9876543210',
        city: 'New Delhi',
        message: 'Long message paragraph.\n'.repeat(30),
        initiative_slug: null,
        initiative_name: null,
        consent_accepted: true,
        immersion_detail: null,
        project_detail: null,
        status_history: [
          {
            previous_status: 'new',
            new_status: 'in_review',
            internal_note: 'Reviewed in popup',
            changed_by_email: 'admin@interactup.in',
            created_at_utc: '2026-12-15T09:10:00Z',
          },
        ],
      })
    }
    if (url.includes('/api/v1/admin/inquiries/inq-long-1')) {
      return jsonResponse({
        public_id: 'inq-long-1',
        reference_code: 'IU-2026-POP001',
        inquiry_type: 'general',
        audience_role: 'student',
        full_name: 'Aarav Mehta',
        email: 'aarav@example.com',
        organization_name: 'InteractUp Partner College',
        subject: 'Very long inquiry subject for popup positioning and scroll verification',
        status: inquiryStatus,
        source_section: 'contact',
        assigned_to_user_public_id: null,
        assigned_to_user_name: null,
        assigned_to_user_email: null,
        created_at_utc: '2026-12-15T08:00:00Z',
        updated_at_utc: '2026-12-15T08:00:00Z',
        phone: '+91 9876543210',
        city: 'New Delhi',
        message: 'Long message paragraph.\n'.repeat(30),
        initiative_slug: null,
        initiative_name: null,
        consent_accepted: true,
        immersion_detail: null,
        project_detail: null,
        status_history: [],
      })
    }
    if (url.includes('/api/v1/admin/inquiries')) {
      return jsonResponse({
        items: [
          {
            public_id: 'inq-long-1',
            reference_code: 'IU-2026-POP001',
            inquiry_type: 'general',
            audience_role: 'student',
            full_name: 'Aarav Mehta',
            email: 'aarav@example.com',
            organization_name: 'InteractUp Partner College',
            subject: 'Very long inquiry subject for popup positioning and scroll verification',
            status: inquiryStatus,
            source_section: 'contact',
            assigned_to_user_public_id: null,
            assigned_to_user_name: null,
            assigned_to_user_email: null,
            created_at_utc: '2026-12-15T08:00:00Z',
            updated_at_utc: '2026-12-15T08:00:00Z',
          },
        ],
        pagination: { page: 1, page_size: 15, total_items: 1, total_pages: 1 },
      })
    }
    if (url.endsWith('/api/v1/team/overview')) {
      return jsonResponse({
        assigned_total: 0,
        assigned_new: 0,
        assigned_in_progress: 0,
        assigned_resolved: 0,
        status_breakdown: {},
        recent_assigned_inquiries: [],
        permissions: [],
      })
    }
    if (url.endsWith('/api/v1/auth/logout')) {
      return Promise.resolve(new Response(null, { status: 204 }))
    }

    return jsonResponse({}, 404)
  })
}

describe('Portal Inquiry Popup Positioning & Dark/Light Theme Integration', () => {
  beforeEach(() => {
    clearInMemoryAuth()
    document.cookie = 'interactup_csrf_token=; Max-Age=0; path=/'
    localStorage.clear()
    delete document.documentElement.dataset.theme
    document.documentElement.style.overflow = ''
    document.body.style.overflow = ''
    document.body.style.paddingRight = ''
    window.history.replaceState(null, '', '/')
    Element.prototype.scrollIntoView = vi.fn()
    window.scrollTo = vi.fn()
  })

  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    clearInMemoryAuth()
    document.cookie = 'interactup_csrf_token=; Max-Age=0; path=/'
    delete (document as unknown as Record<string, unknown>).startViewTransition
  })

  it('renders Inquiry Inspection popup via portal outside main, locks background scroll, and closes via button or Escape', async () => {
    mockPortalBackend()
    window.history.replaceState(null, '', '/admin/login')
    const user = userEvent.setup()

    const { container } = render(<App />)

    await user.type(await screen.findByLabelText(/work email address/i), 'admin@interactup.in')
    await user.type(screen.getByLabelText(/^password$/i), 'Admin!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to admin dashboard/i }))

    expect(await screen.findByRole('heading', { name: /admin overview/i })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^inquiries$/i }))
    const inspectBtn = await screen.findByRole('button', { name: /^inspect$/i })
    await user.click(inspectBtn)

    const dialog = await screen.findByRole('dialog', {
      name: /very long inquiry subject/i,
    })

    // Portal renders directly in document.body, outside <main class="portal-content">
    expect(dialog.parentElement).toBe(document.body)
    expect(container.querySelector('.portal-overlay')).toBeNull()

    // Pinned header + independently scrollable body + accessible close button
    expect(dialog.querySelector('.portal-drawer-header')).not.toBeNull()
    expect(dialog.querySelector('.portal-drawer-body')).not.toBeNull()
    const closeBtn = screen.getByRole('button', { name: /close inquiry details/i })
    expect(closeBtn).toBeVisible()

    // Background page scroll is locked while open
    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflow).toBe('hidden')

    // Escape closes the popup and restores scroll
    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(document.body.style.overflow).toBe('')
    expect(document.documentElement.style.overflow).toBe('')

    // Re-open via Inspect, verify triage update still works, and close via Close button
    await user.click(screen.getByRole('button', { name: /^inspect$/i }))
    expect(await screen.findByLabelText(/^inquiry status$/i)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/^inquiry status$/i), 'in_review')
    await user.type(screen.getByLabelText(/add internal note/i), 'Reviewed in popup')
    await user.click(screen.getByRole('button', { name: /save inquiry update/i }))
    expect(await screen.findByText(/inquiry record updated successfully/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /close inquiry details/i }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(document.body.style.overflow).toBe('')
  })

  it('provides consistent Dark/Light theme toggle across Admin Login, Admin Dashboard, Team Login, Team Dashboard, and Public Website with persistence and view transition', async () => {
    mockPortalBackend()

    const startViewTransitionMock = vi.fn((cb: () => void) => {
      cb()
      return { finished: Promise.resolve(), ready: Promise.resolve(), updateCallbackDone: Promise.resolve() }
    })
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startViewTransitionMock,
    })

    const user = userEvent.setup()

    // 1. Admin Login starts with fallback theme and switches to dark
    window.history.replaceState(null, '', '/admin/login')
    const firstRender = render(<App />)

    const adminLoginToggle = await screen.findByRole('button', { name: /switch to dark theme/i })
    await user.click(adminLoginToggle)

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('interactup-theme')).toBe('dark')
    expect(startViewTransitionMock).toHaveBeenCalledTimes(1)
    expect(document.documentElement.style.getPropertyValue('--reveal-x')).toContain('px')
    expect(document.documentElement.style.getPropertyValue('--reveal-y')).toContain('px')

    // 2. Sign in -> Admin Dashboard keeps dark theme and has toggle in topbar
    await user.type(screen.getByLabelText(/work email address/i), 'admin@interactup.in')
    await user.type(screen.getByLabelText(/^password$/i), 'Admin!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to admin dashboard/i }))

    expect(await screen.findByRole('heading', { name: /admin overview/i })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')

    const adminDashToggle = screen.getByRole('button', { name: /switch to light theme/i })
    await user.click(adminDashToggle)
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('interactup-theme')).toBe('light')

    // 3. Simulate browser refresh on /admin/login -> preserves light theme
    firstRender.unmount()
    clearInMemoryAuth()
    window.history.replaceState(null, '', '/admin/login')
    const secondRender = render(<App />)
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(await screen.findByRole('button', { name: /switch to dark theme/i })).toBeInTheDocument()

    // 4. Navigate to Team Login and Team Dashboard -> theme remains consistent and toggles cleanly
    secondRender.unmount()
    window.history.replaceState(null, '', '/team/login')
    const thirdRender = render(<App />)

    const teamLoginToggle = await screen.findByRole('button', { name: /switch to dark theme/i })
    await user.click(teamLoginToggle)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(localStorage.getItem('interactup-theme')).toBe('dark')

    await user.type(screen.getByLabelText(/work email address/i), 'team@interactup.in')
    await user.type(screen.getByLabelText(/^password$/i), 'Team!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to team dashboard/i }))

    expect(await screen.findByRole('heading', { name: /team overview/i })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(screen.getByRole('button', { name: /switch to light theme/i })).toBeInTheDocument()

    // 5. Public Website respects persisted theme without changing its nav-round button
    thirdRender.unmount()
    window.history.replaceState(null, '', '/')
    render(<App />)
    const publicToggle = await screen.findByRole('button', { name: /switch to light theme/i })
    expect(publicToggle).toHaveClass('nav-round')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('respects prefers-reduced-motion by skipping view transitions during theme toggle', async () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }))

    const startViewTransitionMock = vi.fn()
    Object.defineProperty(document, 'startViewTransition', {
      configurable: true,
      writable: true,
      value: startViewTransitionMock,
    })

    window.history.replaceState(null, '', '/team/login')
    const user = userEvent.setup()
    render(<App />)

    await user.click(await screen.findByRole('button', { name: /switch to dark theme/i }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(startViewTransitionMock).not.toHaveBeenCalled()
  })
})
