import { render, screen, waitFor } from '@testing-library/react'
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

describe('Admin and Team Authentication & Dashboard Integration', () => {
  beforeEach(() => {
    clearInMemoryAuth()
    document.cookie = 'interactup_csrf_token=; Max-Age=0; path=/'
    localStorage.clear()
    window.history.replaceState(null, '', '/')
    Element.prototype.scrollIntoView = vi.fn()
    window.scrollTo = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    clearInMemoryAuth()
    document.cookie = 'interactup_csrf_token=; Max-Age=0; path=/'
  })

  it('never exposes /admin links on public homepage and navigates to /team/login from navbar icon', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input)
      if (url.endsWith('/api/v1/ecosystem/initiatives')) {
        return jsonResponse({ pillars: [], total_initiatives: 0, initiatives: [] })
      }
      if (url.endsWith('/api/v1/projects/tracks')) {
        return jsonResponse({ total_tracks: 0, tracks: [] })
      }
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    render(<App />)

    const allLinks = screen.getAllByRole('link')
    expect(allLinks.some((a) => a.getAttribute('href')?.startsWith('/admin'))).toBe(false)

    await user.click(screen.getByRole('link', { name: /team login/i }))
    expect(await screen.findByRole('heading', { name: /team member sign in/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/team/login')
  })

  it('redirects unauthenticated /admin visits to /admin/login, supports password toggle, and signs in Admin', async () => {
    window.history.replaceState(null, '', '/admin')

    let inquiryStatus = 'new'
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url.endsWith('/api/v1/auth/login') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { email: string; password: string; portal: string }
        expect(body.portal).toBe('admin')
        if (body.password !== 'Admin!Strong#2026') {
          return jsonResponse(
            { error: { code: 'AUTHENTICATION_FAILED', message: 'Invalid email or password.' } },
            401,
          )
        }
        return jsonResponse({
          access_token: 'admin-jwt-token',
          refresh_token: null,
          token_type: 'bearer',
          expires_in_seconds: 900,
          csrf_token: 'csrf-123',
          user: {
            public_id: 'admin-uuid-1',
            email: 'admin@example.com',
            full_name: 'Primary Admin',
            role: 'admin',
            is_active: true,
            last_login_at_utc: '2026-12-14T10:00:00Z',
            permissions: ['admin:overview:read'],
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
          status_breakdown: { new: 1 },
          total_initiatives: 14,
          active_initiatives: 14,
          total_tracks: 6,
          active_tracks: 6,
          total_staff: 2,
          active_staff: 2,
          recent_inquiries: [
            {
              public_id: 'inq-1',
              reference_code: 'IU-2026-ADM001',
              inquiry_type: 'general',
              audience_role: 'student',
              full_name: 'Riya Kapoor',
              email: 'riya@example.com',
              organization_name: null,
              subject: 'General inquiry from test',
              status: inquiryStatus,
              source_section: 'contact',
              assigned_to_user_public_id: null,
              assigned_to_user_name: null,
              assigned_to_user_email: null,
              created_at_utc: '2026-12-14T09:00:00Z',
              updated_at_utc: '2026-12-14T09:00:00Z',
            },
          ],
        })
      }
      if (url.endsWith('/api/v1/admin/staff')) {
        return jsonResponse([
          {
            public_id: 'admin-uuid-1',
            email: 'admin@example.com',
            full_name: 'Primary Admin',
            role: 'admin',
            is_active: true,
            failed_login_attempts: 0,
            locked_until_utc: null,
            last_login_at_utc: '2026-12-14T10:00:00Z',
            created_at_utc: '2026-12-14T08:00:00Z',
            updated_at_utc: '2026-12-14T08:00:00Z',
          },
        ])
      }
      if (url.includes('/api/v1/admin/inquiries/inq-1') && init?.method === 'PATCH') {
        inquiryStatus = 'in_review'
        return jsonResponse({
          public_id: 'inq-1',
          reference_code: 'IU-2026-ADM001',
          inquiry_type: 'general',
          audience_role: 'student',
          full_name: 'Riya Kapoor',
          email: 'riya@example.com',
          organization_name: null,
          subject: 'General inquiry from test',
          status: 'in_review',
          source_section: 'contact',
          assigned_to_user_public_id: null,
          assigned_to_user_name: null,
          assigned_to_user_email: null,
          created_at_utc: '2026-12-14T09:00:00Z',
          updated_at_utc: '2026-12-14T10:00:00Z',
          phone: null,
          city: 'New Delhi',
          message: 'Looking for community details.',
          initiative_slug: null,
          initiative_name: null,
          consent_accepted: true,
          immersion_detail: null,
          project_detail: null,
          status_history: [
            {
              previous_status: 'new',
              new_status: 'in_review',
              internal_note: 'Reviewed by admin',
              changed_by_email: 'admin@example.com',
              created_at_utc: '2026-12-14T10:00:00Z',
            },
          ],
        })
      }
      if (url.includes('/api/v1/admin/inquiries/inq-1')) {
        return jsonResponse({
          public_id: 'inq-1',
          reference_code: 'IU-2026-ADM001',
          inquiry_type: 'general',
          audience_role: 'student',
          full_name: 'Riya Kapoor',
          email: 'riya@example.com',
          organization_name: null,
          subject: 'General inquiry from test',
          status: inquiryStatus,
          source_section: 'contact',
          assigned_to_user_public_id: null,
          assigned_to_user_name: null,
          assigned_to_user_email: null,
          created_at_utc: '2026-12-14T09:00:00Z',
          updated_at_utc: '2026-12-14T09:00:00Z',
          phone: null,
          city: 'New Delhi',
          message: 'Looking for community details.',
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
          items: [],
          pagination: { page: 1, page_size: 15, total_items: 0, total_pages: 0 },
        })
      }
      if (url.endsWith('/api/v1/auth/logout')) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    render(<App />)

    // Redirected to Admin Login
    expect(await screen.findByRole('heading', { name: /admin sign in/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin/login')

    // Password show/hide toggle works
    const passwordInput = screen.getByLabelText(/^password$/i)
    expect(passwordInput).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: /show password/i }))
    expect(passwordInput).toHaveAttribute('type', 'text')

    // Invalid credentials show error message
    await user.type(screen.getByLabelText(/work email address/i), 'admin@example.com')
    await user.type(passwordInput, 'WrongPass')
    await user.click(screen.getByRole('button', { name: /sign in to admin dashboard/i }))
    expect(await screen.findByText('Invalid email or password.')).toBeInTheDocument()

    // Valid Admin login succeeds and enters /admin
    await user.clear(passwordInput)
    await user.type(passwordInput, 'Admin!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to admin dashboard/i }))

    expect(await screen.findByRole('heading', { name: /admin overview/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin')
    expect(screen.getByText('IU-2026-ADM001')).toBeInTheDocument()

    // No tokens stored in localStorage
    expect(localStorage.length).toBe(0)

    // Inspect inquiry and update status
    await user.click(screen.getByText('IU-2026-ADM001'))
    expect(await screen.findByLabelText(/inquiry status/i)).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText(/inquiry status/i), 'in_review')
    await user.type(screen.getByLabelText(/add internal note/i), 'Reviewed by admin')
    await user.click(screen.getByRole('button', { name: /save inquiry update/i }))
    expect(await screen.findByText(/inquiry record updated successfully/i)).toBeInTheDocument()

    // Logout clears session and returns to /admin/login
    await user.click(screen.getByRole('button', { name: /^logout$/i }))
    await waitFor(() => {
      expect(window.location.pathname).toBe('/admin/login')
    })
    expect(fetchSpy).toHaveBeenCalled()
  })

  it('redirects unauthenticated /team/dashboard, allows restricted Team login, and blocks /admin for coordinator', async () => {
    window.history.replaceState(null, '', '/team/dashboard')

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url.endsWith('/api/v1/auth/login') && init?.method === 'POST') {
        return jsonResponse({
          access_token: 'team-jwt-token',
          refresh_token: null,
          token_type: 'bearer',
          expires_in_seconds: 900,
          csrf_token: 'csrf-team',
          user: {
            public_id: 'coord-uuid-1',
            email: 'coord@example.com',
            full_name: 'Team Coordinator',
            role: 'coordinator',
            is_active: true,
            last_login_at_utc: '2026-12-14T10:00:00Z',
            permissions: ['team:overview:read', 'inquiries:assigned:read'],
          },
        })
      }
      if (url.endsWith('/api/v1/team/overview')) {
        return jsonResponse({
          assigned_total: 1,
          assigned_new: 1,
          assigned_in_progress: 0,
          assigned_resolved: 0,
          status_breakdown: { new: 1 },
          recent_assigned_inquiries: [
            {
              public_id: 'inq-team-1',
              reference_code: 'IU-2026-TEAM01',
              inquiry_type: 'initiative',
              audience_role: 'student',
              full_name: 'Aman Verma',
              email: 'aman@example.com',
              organization_name: null,
              subject: 'Assigned student question',
              status: 'new',
              source_section: 'ecosystem',
              assigned_to_user_public_id: 'coord-uuid-1',
              assigned_to_user_name: 'Team Coordinator',
              assigned_to_user_email: 'coord@example.com',
              created_at_utc: '2026-12-14T09:00:00Z',
              updated_at_utc: '2026-12-14T09:00:00Z',
            },
          ],
          permissions: ['team:overview:read', 'inquiries:assigned:read'],
        })
      }
      if (url.endsWith('/api/v1/auth/logout')) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    render(<App />)

    expect(await screen.findByRole('heading', { name: /team member sign in/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/team/login')

    await user.type(screen.getByLabelText(/work email address/i), 'coord@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'Coord!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to team dashboard/i }))

    expect(await screen.findByRole('heading', { name: /team overview/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/team/dashboard')
    expect(screen.getByText('IU-2026-TEAM01')).toBeInTheDocument()

    // Admin-only sections do NOT exist in Team Dashboard sidebar
    expect(screen.queryByRole('button', { name: /security & audit/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /staff accounts/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /live projects/i })).not.toBeInTheDocument()

    // Manually navigating to /admin while signed in as coordinator shows 403 forbidden
    window.history.pushState(null, '', '/admin')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(await screen.findByRole('heading', { name: /administrator access required/i })).toBeInTheDocument()
  })

  it('blocks admin accounts from Team Login and direct /team/dashboard URL access while allowing two admins on Admin Portal', async () => {
    window.history.replaceState(null, '', '/team/login')

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url.endsWith('/api/v1/auth/login') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as { email: string; password: string; portal: string }
        if (body.portal === 'team') {
          return jsonResponse(
            {
              error: {
                code: 'FORBIDDEN',
                message: 'Access to the Team Portal is restricted to team coordinator accounts.',
              },
            },
            403,
          )
        }
        return jsonResponse({
          access_token: 'admin2-jwt-token',
          refresh_token: null,
          token_type: 'bearer',
          expires_in_seconds: 900,
          csrf_token: 'csrf-admin2',
          user: {
            public_id: 'admin-uuid-2',
            email: body.email,
            full_name: 'Second Admin',
            role: 'admin',
            is_active: true,
            last_login_at_utc: '2026-12-14T18:05:00Z',
            permissions: ['admin:overview:read'],
          },
        })
      }
      if (url.endsWith('/api/v1/admin/overview')) {
        return jsonResponse({
          total_inquiries: 0,
          new_inquiries: 0,
          in_progress_inquiries: 0,
          resolved_inquiries: 0,
          archived_inquiries: 0,
          status_breakdown: {},
          total_initiatives: 14,
          active_initiatives: 14,
          total_tracks: 6,
          active_tracks: 6,
          total_staff: 2,
          active_staff: 2,
          recent_inquiries: [],
        })
      }
      if (url.endsWith('/api/v1/admin/staff')) {
        return jsonResponse([])
      }
      if (url.endsWith('/api/v1/auth/logout')) {
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return jsonResponse({}, 404)
    })

    const user = userEvent.setup()
    render(<App />)

    // Admin cannot sign in via /team/login
    expect(await screen.findByRole('heading', { name: /team member sign in/i })).toBeInTheDocument()
    await user.type(screen.getByLabelText(/work email address/i), 'admin2@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'SecondAdmin!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to team dashboard/i }))

    expect(
      await screen.findByText(/access to the team portal is restricted to team coordinator accounts/i),
    ).toBeInTheDocument()
    expect(window.location.pathname).toBe('/team/login')

    // Second Admin signs into Admin Portal successfully
    window.history.pushState(null, '', '/admin/login')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(await screen.findByRole('heading', { name: /admin sign in/i })).toBeInTheDocument()

    await user.type(screen.getByLabelText(/work email address/i), 'admin2@example.com')
    await user.type(screen.getByLabelText(/^password$/i), 'SecondAdmin!Strong#2026')
    await user.click(screen.getByRole('button', { name: /sign in to admin dashboard/i }))
    expect(await screen.findByRole('heading', { name: /admin overview/i })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/admin')

    // Direct URL navigation by Admin to /team/dashboard is blocked with 403
    window.history.pushState(null, '', '/team/dashboard')
    window.dispatchEvent(new PopStateEvent('popstate'))
    expect(await screen.findByRole('heading', { name: /team coordinator access required/i })).toBeInTheDocument()
  })
})
