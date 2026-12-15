import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { dispatchInquiryPrefill } from '../api/inquiries'
import InquirySection from '../components/InquirySection'

function mockFetchCatalogAndSubmit(submitHandler: () => Promise<Response>) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : input.toString()
    if (url.endsWith('/api/v1/ecosystem/initiatives')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            pillars: ['Soft Skills & Stage'],
            total_initiatives: 1,
            initiatives: [
              {
                slug: 'fluency-sessions',
                name: 'Fluency & Weekend Sessions',
                pillar: 'Soft Skills & Stage',
                description: 'Speaking and fluency practice.',
                access_note: 'Requires confirmation',
                audiences: ['student'],
                sort_order: 1,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    }
    if (url.endsWith('/api/v1/projects/tracks')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            total_tracks: 1,
            tracks: [
              {
                slug: 'mystery-audit',
                category_tag: 'AUDIT',
                title: 'Mystery Audit',
                summary: 'Store and branch audits.',
                detail_description: 'Structured evaluations.',
                is_featured: true,
                sort_order: 1,
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    }
    if (url.endsWith('/api/v1/inquiries') && init?.method === 'POST') {
      return submitHandler()
    }
    return Promise.reject(new Error(`Unexpected fetch URL: ${url}`))
  })
}

describe('InquirySection integration', () => {
  it('shows client validation messages before calling API', async () => {
    const fetchSpy = mockFetchCatalogAndSubmit(async () =>
      new Response('{}', { status: 201 }),
    )
    const user = userEvent.setup()
    render(<InquirySection />)

    await user.click(screen.getByRole('button', { name: /send inquiry/i }))

    expect(
      screen.getByText(/please review the highlighted fields before submitting/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/please enter your full name/i)).toBeInTheDocument()
    expect(screen.getByText(/please enter a valid email address/i)).toBeInTheDocument()

    const postCalls = fetchSpy.mock.calls.filter(
      ([u, init]) => String(u).endsWith('/api/v1/inquiries') && init?.method === 'POST',
    )
    expect(postCalls).toHaveLength(0)
  })

  it('submits inquiry, shows loading state, and displays server reference code', async () => {
    let resolvePost!: (value: Response) => void
    mockFetchCatalogAndSubmit(
      () =>
        new Promise<Response>((resolve) => {
          resolvePost = resolve
        }),
    )

    const user = userEvent.setup()
    render(<InquirySection />)

    await user.type(screen.getByLabelText(/full name/i), 'Ananya Sharma')
    await user.type(screen.getByLabelText(/email address/i), 'ananya@example.com')
    await user.type(screen.getByLabelText(/subject/i), 'Fluency cohort enquiry')
    await user.type(
      screen.getByLabelText(/message \/ brief/i),
      'Interested in joining the weekend fluency circle next month.',
    )
    await user.click(screen.getByRole('checkbox'))

    await user.click(screen.getByRole('button', { name: /send inquiry/i }))
    expect(screen.getByRole('button', { name: /submitting inquiry/i })).toBeDisabled()

    resolvePost(
      new Response(
        JSON.stringify({
          public_id: 'uuid-1234',
          reference_code: 'IU-2026-XYZ987',
          inquiry_type: 'general',
          status: 'new',
          created_at_utc: '2026-12-14T09:00:00Z',
          indicative_estimate_inr: null,
          estimate_disclaimer: null,
          message: 'Thank you, Ananya Sharma. Your inquiry has been recorded under reference IU-2026-XYZ987.',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    expect(await screen.findByText('IU-2026-XYZ987')).toBeInTheDocument()
    expect(screen.getByText(/we have received your brief/i)).toBeInTheDocument()
  })

  it('handles backend 422 validation errors and network retry cleanly', async () => {
    let attempt = 0
    mockFetchCatalogAndSubmit(async () => {
      attempt += 1
      if (attempt === 1) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'VALIDATION_ERROR',
              message: 'Please review the highlighted fields and try again.',
              details: [{ field: 'email', message: 'Email domain is invalid.' }],
            },
          }),
          { status: 422, headers: { 'Content-Type': 'application/json' } },
        )
      }
      if (attempt === 2) {
        throw new TypeError('Failed to fetch')
      }
      return new Response(
        JSON.stringify({
          public_id: 'uuid-5678',
          reference_code: 'IU-2026-RETRY1',
          inquiry_type: 'general',
          status: 'new',
          created_at_utc: '2026-12-14T09:05:00Z',
          indicative_estimate_inr: null,
          estimate_disclaimer: null,
          message: 'Recorded after retry.',
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const user = userEvent.setup()
    render(<InquirySection />)

    await user.type(screen.getByLabelText(/full name/i), 'Vikram Patel')
    await user.type(screen.getByLabelText(/email address/i), 'vikram@example.com')
    await user.type(screen.getByLabelText(/subject/i), 'Testing API error handling')
    await user.type(
      screen.getByLabelText(/message \/ brief/i),
      'Checking validation error and network retry states.',
    )
    await user.click(screen.getByRole('checkbox'))

    // Attempt 1 -> 422 validation error
    await user.click(screen.getByRole('button', { name: /send inquiry/i }))
    expect(await screen.findByText('Email domain is invalid.')).toBeInTheDocument()

    // Attempt 2 -> network failure exposes Retry button
    await user.click(screen.getByRole('button', { name: /send inquiry/i }))
    const retryBtn = await screen.findByRole('button', { name: /retry/i })
    expect(retryBtn).toBeInTheDocument()

    // Attempt 3 -> Retry succeeds
    await user.click(retryBtn)
    expect(await screen.findByText('IU-2026-RETRY1')).toBeInTheDocument()
  })

  it('falls back safely to built-in catalog when API catalog endpoints fail and supports prefill', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Offline'))
    render(<InquirySection />)

    await waitFor(() => {
      expect(
        screen.getByText(/showing built-in initiative and track lists/i),
      ).toBeInTheDocument()
    })

    dispatchInquiryPrefill({
      inquiryType: 'immersion',
      audienceRole: 'college',
      cohortStudents: 50,
      programmeDays: 3,
      sourceSection: 'immersion',
      subject: 'University Immersion enquiry (50 students, 3 days)',
    })

    expect(await screen.findByLabelText(/cohort students/i)).toHaveValue(50)
    expect(screen.getByLabelText(/programme days/i)).toHaveValue(3)
    expect(screen.getByText('₹75,000')).toBeInTheDocument()
  })
})
