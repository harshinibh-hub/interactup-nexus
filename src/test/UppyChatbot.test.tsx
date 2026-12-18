import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import Assistant from '../components/Assistant'
import { ThemeProvider } from '../context/ThemeContext'

describe('Uppy AI Chatbot', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/#home')
    Element.prototype.scrollIntoView = vi.fn()
    window.scrollTo = vi.fn()
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('opens chat, sends multi-turn questions with context, executes safe navigation, and clears chat', async () => {
    let callCount = 0
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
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
      if (url.endsWith('/api/v1/assistant/chat') && init?.method === 'POST') {
        callCount += 1
        const body = JSON.parse(String(init.body)) as {
          message: string
          history: { role: string; content: string }[]
        }
        if (callCount === 1) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                answer: 'The 30-Second Speaker Booth lets you practice impromptu speaking with live metrics.',
                navigation: null,
                suggested_followups: ['Take me to the Speaker Booth'],
                grounding_note: 'verified_website_info',
              }),
              { status: 200, headers: { 'Content-Type': 'application/json' } },
            ),
          )
        }
        expect(body.history).toHaveLength(2)
        return Promise.resolve(
          new Response(
            JSON.stringify({
              answer: 'Opening the 30-Second Speaker Booth now!',
              navigation: {
                action: 'navigate',
                destination: 'booth',
                label: '30-Second Speaker Booth',
                href: '/booth#booth',
              },
              suggested_followups: [],
              grounding_note: 'verified_website_info',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
        )
      }
      return Promise.resolve(new Response('{}', { status: 404 }))
    })

    const user = userEvent.setup()
    render(<App />)

    // Open Uppy drawer
    await user.click(screen.getByRole('button', { name: /open uppy ai assistant/i }))
    expect(screen.getByRole('dialog', { name: /uppy ai assistant/i })).toBeInTheDocument()

    // First message
    const input = screen.getByLabelText(/ask uppy a question/i)
    await user.type(input, 'What is the Speaker Booth?{enter}')

    expect(
      await screen.findByText(/lets you practice impromptu speaking with live metrics/i),
    ).toBeInTheDocument()

    // Second follow-up triggers verified navigation to /booth
    await user.type(input, 'Take me there{enter}')
    expect(await screen.findByText(/opening the 30-second speaker booth now/i)).toBeInTheDocument()

    await waitFor(() => {
      expect(window.location.pathname).toBe('/booth')
      expect(window.location.hash).toBe('#booth')
    })

    // Clear conversation resets messages back to welcome
    await user.click(screen.getByRole('button', { name: /clear conversation/i }))
    expect(
      screen.queryByText(/opening the 30-second speaker booth now/i),
    ).not.toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalled()
  })

  it('ignores unverified/admin navigation targets and surfaces honest 503 API configuration errors', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'AI_NOT_CONFIGURED',
              message: 'AI features are not configured on the server yet.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answer: 'I cannot open internal portals.',
            navigation: {
              action: 'navigate',
              destination: '/admin',
              label: 'Admin',
              href: '/admin',
            },
            suggested_followups: [],
            grounding_note: 'verified_website_info',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Assistant page="/" activeSectionId="home" />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: /open uppy ai assistant/i }))
    await user.type(screen.getByLabelText(/ask uppy a question/i), 'Hello{enter}')

    expect(
      await screen.findByText(/ai features are not configured on the server yet/i),
    ).toBeInTheDocument()

    // Retry gets a response with bogus "/admin" destination -> safely dropped, never navigates
    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(await screen.findByText(/i cannot open internal portals/i)).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
    expect(screen.queryByRole('button', { name: /go to admin/i })).not.toBeInTheDocument()
    // Retrying must not duplicate the user prompt bubble
    expect(screen.getAllByText('Hello')).toHaveLength(1)
  })

  it('handles temporary 503 unavailability, preserves history on retry, and prevents stale errors after clearing chat', async () => {
    let rejectInFlight!: (reason?: unknown) => void
    const pendingPromise = new Promise<Response>((_resolve, reject) => {
      rejectInFlight = reject
    })

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'AI_PROVIDER_UNAVAILABLE',
              message: 'The AI service is temporarily unavailable. Please try again in a moment.',
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            answer: 'InteractUp connects students, colleges, brands, and founders across 14 initiatives.',
            navigation: null,
            suggested_followups: ['Explore initiatives'],
            grounding_note: 'verified_website_info',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockImplementationOnce((_input, init) => {
        init?.signal?.addEventListener('abort', () => {
          rejectInFlight(new DOMException('Aborted', 'AbortError'))
        })
        return pendingPromise
      })

    const user = userEvent.setup()
    render(
      <ThemeProvider>
        <Assistant page="/ecosystem" activeSectionId="ecosystem" />
      </ThemeProvider>,
    )

    await user.click(screen.getByRole('button', { name: /open uppy ai assistant/i }))
    const input = screen.getByLabelText(/ask uppy a question/i)
    await user.type(input, 'What is InteractUp?{enter}')

    expect(
      await screen.findByText(/the ai service is temporarily unavailable/i),
    ).toBeInTheDocument()

    // Retry succeeds cleanly without duplicating the prompt
    await user.click(screen.getByRole('button', { name: /retry/i }))
    expect(
      await screen.findByText(/connects students, colleges, brands, and founders/i),
    ).toBeInTheDocument()
    expect(screen.getAllByText('What is InteractUp?')).toHaveLength(1)

    // Send another message and clear conversation while it is still in flight
    await user.type(input, 'Second question{enter}')
    expect(screen.getByText(/uppy is thinking/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /clear conversation/i }))

    await act(async () => {
      await Promise.resolve()
    })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByText(/second question/i)).not.toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledTimes(3)
  })
})
