import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AdminAnnouncementsPanel from '../components/admin/AdminAnnouncementsPanel'
import Announcements from '../pages/Announcements'

describe('Announcements public view and admin publishing compatibility', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders backend announcements newest-first and handles error + retry', async () => {
    let failFirst = true
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input)
      if (url.endsWith('/api/v1/announcements')) {
        if (failFirst) {
          failFirst = false
          return Promise.resolve(
            new Response(
              JSON.stringify({
                error: { code: 'DATABASE_UNAVAILABLE', message: 'Temporary error' },
              }),
              { status: 503, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              announcements: [
                {
                  id: 'ann-1',
                  title: 'Older Announcement',
                  body: 'First published item.',
                  published_at_utc: '2026-12-15T10:00:00Z',
                },
                {
                  id: 'ann-2',
                  title: 'Latest Announcement',
                  body: 'Newest update for students.',
                  published_at_utc: '2026-12-17T08:00:00Z',
                },
              ],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })

    const user = userEvent.setup()
    render(<Announcements />)

    expect(await screen.findByText(/couldn't load announcements/i)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /try again/i }))

    const headings = await screen.findAllByRole('heading', { level: 3 })
    expect(headings.map((h) => h.textContent)).toEqual([
      'Latest Announcement',
      'Older Announcement',
    ])
    expect(screen.getByText('Newest update for students.')).toBeInTheDocument()
  })

  it('shows empty state when backend returns 200 with empty announcements array', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ announcements: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )

    render(<Announcements />)
    expect(await screen.findByText('No announcements yet')).toBeInTheDocument()
  })

  it('publishes and deletes announcements via AdminAnnouncementsPanel matching backend contract', async () => {
    const store = [
      {
        id: 'ann-existing',
        title: 'Initial Notice',
        body: 'Existing notice body',
        published_at_utc: '2026-12-16T09:00:00Z',
      },
    ]

    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input)
      if (url.endsWith('/api/v1/announcements')) {
        return Promise.resolve(
          new Response(JSON.stringify({ announcements: [...store] }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      if (url.endsWith('/api/v1/admin/announcements') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body)) as { title: string; body: string }
        const created = {
          id: 'ann-new',
          title: payload.title,
          body: payload.body,
          published_at_utc: '2026-12-17T10:00:00Z',
        }
        store.unshift(created)
        return Promise.resolve(
          new Response(JSON.stringify(created), {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      }
      if (url.endsWith('/api/v1/admin/announcements/ann-new') && init?.method === 'DELETE') {
        const idx = store.findIndex((a) => a.id === 'ann-new')
        if (idx >= 0) store.splice(idx, 1)
        return Promise.resolve(new Response(null, { status: 204 }))
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })

    const user = userEvent.setup()
    render(<AdminAnnouncementsPanel />)

    expect(await screen.findByText('Initial Notice')).toBeInTheDocument()

    await user.type(screen.getByLabelText(/title/i), 'Winter Cohort Update')
    await user.type(screen.getByLabelText(/message/i), 'Applications close Friday.')
    await user.click(screen.getByRole('button', { name: /publish announcement/i }))

    expect(await screen.findByText('Winter Cohort Update')).toBeInTheDocument()

    const deleteButtons = screen.getAllByRole('button', { name: /^delete$/i })
    await user.click(deleteButtons[0])
    await user.click(screen.getByRole('button', { name: /delete announcement/i }))

    await waitFor(() => {
      expect(screen.queryByText('Winter Cohort Update')).not.toBeInTheDocument()
    })
  })
})
