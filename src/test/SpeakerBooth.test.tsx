import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeSpeakerMetrics } from '../data/speakerBooth'
import SpeakerBooth from '../pages/SpeakerBooth'

function setupAudioAndMicMocks(options?: { denyMic?: boolean; unsupportedSpeech?: boolean }) {
  const stopTrack = vi.fn()
  const mockStream = {
    getTracks: () => [{ stop: stopTrack, onended: null as (() => void) | null }],
  } as unknown as MediaStream

  const getUserMediaMock = options?.denyMic
    ? vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'))
    : vi.fn().mockResolvedValue(mockStream)

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: getUserMediaMock },
  })

  const closeAudioCtx = vi.fn().mockResolvedValue(undefined)
  class MockAudioContext {
    createMediaStreamSource = vi.fn(() => ({ connect: vi.fn() }))
    createAnalyser = vi.fn(() => ({
      fftSize: 256,
      frequencyBinCount: 128,
      getByteTimeDomainData: vi.fn((arr: Uint8Array) => arr.fill(140)),
      getByteFrequencyData: vi.fn((arr: Uint8Array) => arr.fill(100)),
    }))
    close = closeAudioCtx
  }
  vi.stubGlobal('AudioContext', MockAudioContext)

  let recognitionInstance: {
    onresult: ((ev: unknown) => void) | null
    onerror: ((ev: unknown) => void) | null
    onend: (() => void) | null
    stop: ReturnType<typeof vi.fn>
  } | null = null

  if (options?.unsupportedSpeech) {
    delete (window as unknown as Record<string, unknown>).SpeechRecognition
    delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition
  } else {
    class MockSpeechRecognition {
      continuous = false
      interimResults = false
      lang = 'en-US'
      onresult = null
      onerror = null
      onend = null
      start = vi.fn()
      stop = vi.fn()
      abort = vi.fn()
      constructor() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        recognitionInstance = this
      }
    }
    vi.stubGlobal('SpeechRecognition', MockSpeechRecognition)
  }

  return {
    getUserMediaMock,
    stopTrack,
    closeAudioCtx,
    getRecognition: () => recognitionInstance,
  }
}

describe('30-Second Speaker Booth', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('computes honest duration, word count, estimated WPM, filler breakdown, and pauses', () => {
    const metrics = computeSpeakerMetrics({
      topic: 'How impromptu public speaking conquered my stage fear',
      finalTranscript: 'Um public speaking actually helped me like build confidence over time',
      interimTranscript: 'fast',
      durationSeconds: 30,
      speechSupported: true,
      micActiveDuringSession: true,
      pauseCount: 2,
      totalFrames: 100,
      audibleFrames: 70,
    })

    expect(metrics.durationSeconds).toBe(30)
    expect(metrics.wordCount).toBe(12)
    expect(metrics.estimatedWpm).toBe(24)
    expect(metrics.fillerCount).toBe(3)
    expect(metrics.pauseCount).toBe(2)
    expect(metrics.audibleVoicePercent).toBe(70)
    expect(metrics.transcriptCompleteness).toBe('partial')
  })

  it('does not request microphone until Start Challenge, captures live speech, cleans up tracks, and fetches Gemini AI review', async () => {
    const { getUserMediaMock, stopTrack, closeAudioCtx, getRecognition } =
      setupAudioAndMicMocks()

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          overall_feedback: 'Strong opening point and relevant workplace example.',
          topic_relevance: 'Stayed tightly focused on the impromptu prompt.',
          clarity: 'Ideas progressed clearly across the attempt.',
          structure: 'Clear hook followed by one supporting observation.',
          reasoning: 'Used a grounded personal scenario to justify the claim.',
          vocabulary: 'Direct phrasing with only one filler word.',
          strengths: ['Clear thesis statement', 'Concise practical example'],
          improvements: ['Wrap up with a short closing takeaway'],
          better_answer_suggestion: 'Lead with your thesis, give one crisp example, and finish with a 1-sentence summary.',
          next_practice: 'Practice pausing silently instead of saying "like" between points.',
          metrics_context: { word_count: 13, duration_seconds: 5, estimated_wpm: 156 },
          disclaimer: 'AI qualitative feedback is generated from your text transcript only.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    const user = userEvent.setup()
    const { unmount } = render(<SpeakerBooth />)

    // Mic is NOT requested on mount
    expect(getUserMediaMock).not.toHaveBeenCalled()
    expect(screen.getByText('30s')).toBeInTheDocument()

    // Start challenge -> requests mic permission
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    expect(getUserMediaMock).toHaveBeenCalledWith({ audio: true })
    expect(await screen.findByText(/rec: speech analysis live/i)).toBeInTheDocument()

    // Simulate partial + final SpeechRecognition events
    act(() => {
      getRecognition()?.onresult?.({
        resultIndex: 0,
        results: [
          { isFinal: true, length: 1, 0: { transcript: 'Public speaking builds clarity because' } },
          { isFinal: false, length: 1, 0: { transcript: 'you organize thoughts fast under pressure' } },
        ],
      })
    })
    expect(screen.getByText(/public speaking builds clarity because/i)).toBeInTheDocument()

    // Stop early -> cleans up mic tracks and AudioContext
    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))
    expect(stopTrack).toHaveBeenCalledTimes(1)
    expect(closeAudioCtx).toHaveBeenCalledTimes(1)

    expect(await screen.findByText(/session diagnostic & metrics/i)).toBeInTheDocument()
    expect(screen.getByText('11')).toBeInTheDocument()

    // Request Gemini AI Speaking Coach review
    await user.click(screen.getByRole('button', { name: /get ai speaking review/i }))
    expect(await screen.findByText(/strong opening point and relevant workplace example/i)).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/v1/speaker-booth/review',
      expect.objectContaining({ method: 'POST' }),
    )

    unmount()
  })

  it('handles microphone denial and unsupported SpeechRecognition honestly without crashing', async () => {
    setupAudioAndMicMocks({ denyMic: true, unsupportedSpeech: true })

    const user = userEvent.setup()
    render(<SpeakerBooth />)

    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))

    expect(await screen.findByText(/microphone permission was denied/i)).toBeInTheDocument()
    expect(screen.getByText(/live speech-to-text is not supported in this browser/i)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))
    expect(await screen.findByText(/timed audio practice completed/i)).toBeInTheDocument()

    const aiBtn = screen.getByRole('button', { name: /get ai speaking review/i })
    expect(aiBtn).toBeDisabled()
    expect(
      screen.getByText(/transcript-based ai review cannot be produced/i),
    ).toBeInTheDocument()
  })

  it('releases microphone tracks when unmounting mid-recording', async () => {
    const { stopTrack, closeAudioCtx } = setupAudioAndMicMocks()
    const user = userEvent.setup()

    const { unmount } = render(<SpeakerBooth />)
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await waitFor(() => expect(screen.getByText(/rec: speech analysis live/i)).toBeInTheDocument())

    unmount()
    expect(stopTrack).toHaveBeenCalledTimes(1)
    expect(closeAudioCtx).toHaveBeenCalledTimes(1)
  })
})
