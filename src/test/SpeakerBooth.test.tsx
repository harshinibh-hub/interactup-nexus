import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeSpeakerMetrics, SPEAKER_BOOTH_TOPICS } from '../data/speakerBooth'
import SpeakerBooth from '../pages/SpeakerBooth'

type MockMediaRecorderInstance = {
  stream: MediaStream
  mimeType: string
  state: 'inactive' | 'recording' | 'paused'
  ondataavailable: ((ev: { data: Blob }) => void) | null
  onerror: ((ev: Event) => void) | null
  onstop: (() => void) | null
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
  requestData: ReturnType<typeof vi.fn>
}

function setupAudioAndMicMocks(options?: {
  denyMic?: boolean
  missingMic?: boolean
  unsupportedMic?: boolean
  pendingMicPromise?: Promise<MediaStream>
  suspendedAudioCtx?: boolean
  failMediaRecorderStart?: boolean
  emptyRecordedAudio?: boolean
  asyncRecorderStop?: boolean
  silentAudio?: boolean
}) {
  const tracks: Array<{
    stop: ReturnType<typeof vi.fn>
    onended: (() => void) | null
    readyState: string
  }> = []
  const stopTrack = vi.fn()
  const makeFreshStream = () => {
    const track = {
      stop: vi.fn(() => {
        track.readyState = 'ended'
        stopTrack()
      }),
      onended: null as (() => void) | null,
      readyState: 'live',
    }
    tracks.push(track)
    return {
      getTracks: () => [track],
      getAudioTracks: () => [track],
    } as unknown as MediaStream
  }
  const mockStream = makeFreshStream()
  tracks.length = 0

  const getUserMediaMock = options?.pendingMicPromise
    ? vi.fn().mockReturnValue(options.pendingMicPromise)
    : options?.denyMic
      ? vi.fn().mockRejectedValue(new DOMException('Permission denied', 'NotAllowedError'))
      : options?.missingMic
        ? vi.fn().mockRejectedValue(new DOMException('Requested device not found', 'NotFoundError'))
        : vi.fn().mockImplementation(() => Promise.resolve(makeFreshStream()))

  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: options?.unsupportedMic ? undefined : { getUserMedia: getUserMediaMock },
  })

  const closeAudioCtx = vi.fn().mockResolvedValue(undefined)
  const resumeAudioCtx = vi.fn().mockResolvedValue(undefined)
  const disconnectSource = vi.fn()
  const disconnectAnalyser = vi.fn()
  const getByteTimeDomainDataSpy = vi.fn((arr: Uint8Array) =>
    arr.fill(options?.silentAudio ? 128 : 140),
  )
  const getByteFrequencyDataSpy = vi.fn((arr: Uint8Array) =>
    arr.fill(options?.silentAudio ? 0 : 100),
  )
  const createMediaStreamSourceSpy = vi.fn(() => ({
    connect: vi.fn(),
    disconnect: disconnectSource,
  }))
  const analyserObj = {
    fftSize: 256,
    frequencyBinCount: 128,
    getByteTimeDomainData: getByteTimeDomainDataSpy,
    getByteFrequencyData: getByteFrequencyDataSpy,
    disconnect: disconnectAnalyser,
  }
  const createAnalyserSpy = vi.fn(() => analyserObj)

  class MockAudioContext {
    state = options?.suspendedAudioCtx ? 'suspended' : 'running'
    resume = resumeAudioCtx
    createMediaStreamSource = createMediaStreamSourceSpy
    createAnalyser = createAnalyserSpy
    close = closeAudioCtx
  }
  vi.stubGlobal('AudioContext', MockAudioContext)

  const mediaRecorders: MockMediaRecorderInstance[] = []
  class MockMediaRecorder implements MockMediaRecorderInstance {
    static isTypeSupported = vi.fn((mime: string) => mime === 'audio/webm;codecs=opus')
    stream: MediaStream
    mimeType = 'audio/webm;codecs=opus'
    state: 'inactive' | 'recording' | 'paused' = 'inactive'
    ondataavailable: ((ev: { data: Blob }) => void) | null = null
    onerror: ((ev: Event) => void) | null = null
    onstop: (() => void) | null = null
    requestData = vi.fn()
    start = vi.fn(() => {
      if (options?.failMediaRecorderStart) {
        throw new DOMException('Recorder failed', 'NotSupportedError')
      }
      this.state = 'recording'
    })
    stop = vi.fn(() => {
      if (this.state === 'inactive') return
      this.state = 'inactive'
      const flush = () => {
        if (!options?.emptyRecordedAudio) {
          this.ondataavailable?.({
            data: new Blob(['webm-audio-bytes-payload'], {
              type: 'audio/webm;codecs=opus',
            }),
          })
        }
        this.onstop?.()
      }
      if (options?.asyncRecorderStop) {
        setTimeout(flush, 20)
      } else {
        flush()
      }
    })
    constructor(stream: MediaStream, opts?: MediaRecorderOptions) {
      this.stream = stream
      if (opts?.mimeType) {
        this.mimeType = opts.mimeType
      }
      mediaRecorders.push(this)
    }
  }
  vi.stubGlobal('MediaRecorder', MockMediaRecorder)

  // Prove SpeakerBooth NEVER instantiates or relies on browser SpeechRecognition
  const speechSpy = vi.fn(() => {
    throw new Error('Browser SpeechRecognition must not be used')
  })
  vi.stubGlobal('SpeechRecognition', speechSpy)
  vi.stubGlobal('webkitSpeechRecognition', speechSpy)

  return {
    mockStream,
    getUserMediaMock,
    stopTrack,
    getTracks: () => tracks,
    closeAudioCtx,
    resumeAudioCtx,
    disconnectSource,
    disconnectAnalyser,
    createMediaStreamSourceSpy,
    createAnalyserSpy,
    getByteTimeDomainDataSpy,
    getByteFrequencyDataSpy,
    mediaRecorders,
    speechSpy,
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
      transcript: 'Um public speaking actually helped me like build confidence over time fast',
      durationSeconds: 30,
      transcriptionStatus: 'completed',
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
    expect(metrics.transcriptCompleteness).toBe('complete')
  })

  it('never uses browser SpeechRecognition, uploads MediaRecorder audio to Faster-Whisper endpoint, displays returned transcript, and fetches AI review', async () => {
    const { getUserMediaMock, stopTrack, closeAudioCtx, speechSpy } =
      setupAudioAndMicMocks({ asyncRecorderStop: true })

    let resolveTranscribe!: (value: Response) => void
    const pendingTranscribe = new Promise<Response>((resolve) => {
      resolveTranscribe = resolve
    })

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementationOnce(() => pendingTranscribe)
      .mockResolvedValueOnce(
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
            better_answer_suggestion:
              'Lead with your thesis, give one crisp example, and finish with a 1-sentence summary.',
            next_practice:
              'Practice pausing silently instead of saying "like" between points.',
            metrics_context: { word_count: 11, duration_seconds: 5, estimated_wpm: 132 },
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

    // Start challenge -> requests mic permission and records without SpeechRecognition
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    expect(getUserMediaMock).toHaveBeenCalledWith({ audio: true })
    expect(await screen.findByText(/rec: recording live/i)).toBeInTheDocument()
    expect(speechSpy).not.toHaveBeenCalled()

    // Stop early -> cleans up mic tracks & AudioContext and enters transcribing state (NOT complete yet!)
    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))
    expect(stopTrack).toHaveBeenCalledTimes(1)
    expect(closeAudioCtx).toHaveBeenCalledTimes(1)

    expect(await screen.findByText(/transcription: transcribing audio/i)).toBeInTheDocument()
    expect(screen.queryByText(/complete \(base\.en\)/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /get ai speaking review/i })).toBeDisabled()

    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1))
    const [transcribeUrl, transcribeInit] = fetchSpy.mock.calls[0]
    expect(transcribeUrl).toBe('/api/v1/speaker-booth/transcribe')
    expect(transcribeInit?.method).toBe('POST')
    expect(transcribeInit?.body).toBeInstanceOf(FormData)
    const uploadedAudio = (transcribeInit?.body as FormData).get('audio')
    expect(uploadedAudio).toBeInstanceOf(File)

    // Backend returns actual transcript
    await act(async () => {
      resolveTranscribe(
        new Response(
          JSON.stringify({
            transcript:
              'Public speaking builds clarity because you organize thoughts fast under pressure',
            status: 'completed',
            language: 'en',
            duration_seconds: 5.0,
            model: 'base.en',
            word_count: 11,
            message: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    })

    expect(await screen.findByText(/complete \(base\.en\)/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/spoken transcript/i)).toHaveValue(
      'Public speaking builds clarity because you organize thoughts fast under pressure',
    )
    expect(screen.getByText('11')).toBeInTheDocument()

    // Request Gemini AI Speaking Coach review
    const aiBtn = screen.getByRole('button', { name: /get ai speaking review/i })
    expect(aiBtn).toBeEnabled()
    await user.click(aiBtn)
    expect(
      await screen.findByText(/strong opening point and relevant workplace example/i),
    ).toBeInTheDocument()
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      '/api/v1/speaker-booth/review',
      expect.objectContaining({ method: 'POST' }),
    )
    expect(speechSpy).not.toHaveBeenCalled()

    unmount()
  })

  it('handles transcription failure with actual reason, retry upload, manual transcript fallback, and topic preservation', async () => {
    const { stopTrack, closeAudioCtx } = setupAudioAndMicMocks()
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'TRANSCRIPTION_MODEL_UNAVAILABLE',
              message:
                "Unable to load or download the local Faster-Whisper 'base.en' model.",
            },
          }),
          { status: 503, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            transcript: '',
            status: 'no_speech',
            language: 'en',
            duration_seconds: 3.0,
            model: 'base.en',
            word_count: 0,
            message: 'No recognizable speech was detected in the recorded audio.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            overall_feedback: 'Your structure is concise and easy to follow.',
            topic_relevance: 'On topic.',
            clarity: 'Clear.',
            structure: 'Concise.',
            reasoning: 'Good example.',
            vocabulary: 'Direct.',
            strengths: ['Clear main point'],
            improvements: ['Add one concrete metric'],
            better_answer_suggestion: 'Lead with your conclusion, then give one real example.',
            next_practice: 'Record another 30-second take focusing on one measurable outcome.',
            metrics_context: { word_count: 10, duration_seconds: 1, estimated_wpm: 300 },
            disclaimer:
              'Transcript-based coaching only—acoustic tone and pronunciation were not analyzed.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const user = userEvent.setup()
    render(<SpeakerBooth />)

    const topicEl = () => document.getElementById('booth-topic-text')?.textContent ?? ''
    await user.click(screen.getByRole('button', { name: /new topic/i }))
    const lockedTopic = topicEl()

    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await screen.findByText(/rec: recording live/i)

    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))
    expect(stopTrack).toHaveBeenCalledTimes(1)
    expect(closeAudioCtx).toHaveBeenCalledTimes(1)

    // Shows actual backend failure message, NEVER shows success or fabricated text
    expect(
      await screen.findByText(/unable to load or download the local faster-whisper 'base\.en' model/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/failed \(manual ready\)/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/spoken transcript/i)).toHaveValue('')
    expect(topicEl()).toBe(lockedTopic)
    expect(document.querySelector('.scorecard-topic-line strong')?.textContent).toBe(lockedTopic)

    // Retry transcription re-uploads audio without losing topic
    await user.click(screen.getByRole('button', { name: /retry transcription/i }))
    expect(
      await screen.findByText(/no recognizable speech was detected in the recorded audio/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/no speech detected \(manual ready\)/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/spoken transcript/i)).toHaveValue('')
    expect(topicEl()).toBe(lockedTopic)

    // Manual transcript fallback: disabled below 5 words, enabled at >= 5 words
    const aiBtn = screen.getByRole('button', { name: /get ai speaking review/i })
    expect(aiBtn).toBeDisabled()

    const transcriptInput = screen.getByLabelText(/spoken transcript/i)
    await user.type(transcriptInput, 'Only four words')
    expect(aiBtn).toBeDisabled()

    await user.clear(transcriptInput)
    await user.type(
      transcriptInput,
      'Clear structure helps every audience remember your core idea quickly',
    )
    expect(aiBtn).toBeEnabled()

    await user.click(aiBtn)
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(3))
    const reviewPayload = JSON.parse(String(fetchSpy.mock.calls[2][1]?.body)) as {
      topic: string
      transcript: string
      metrics: { word_count: number; transcript_completeness: string }
    }
    expect(reviewPayload.topic).toBe(lockedTopic)
    expect(reviewPayload.transcript).toBe(
      'Clear structure helps every audience remember your core idea quickly',
    )
    expect(reviewPayload.metrics.word_count).toBe(10)
    expect(reviewPayload.metrics.transcript_completeness).toBe('partial')
    expect(
      await screen.findByText(/your structure is concise and easy to follow/i),
    ).toBeInTheDocument()
  })

  it('handles empty recorded audio cleanly without uploading empty payload or marking success', async () => {
    const { stopTrack, closeAudioCtx } = setupAudioAndMicMocks({ emptyRecordedAudio: true })
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const user = userEvent.setup()

    render(<SpeakerBooth />)
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await screen.findByText(/rec: recording live/i)

    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))
    expect(stopTrack).toHaveBeenCalledTimes(1)
    expect(closeAudioCtx).toHaveBeenCalledTimes(1)

    expect(
      await screen.findByText(/no audio data was captured from the microphone recorder/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/failed \(manual ready\)/i)).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('handles microphone permission denial without entering recording mode and releases mic on unmount', async () => {
    const deniedMocks = setupAudioAndMicMocks({ denyMic: true })
    const user = userEvent.setup()
    const deniedView = render(<SpeakerBooth />)
    const topicBeforeDeny = document.getElementById('booth-topic-text')?.textContent ?? ''

    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))

    expect(await screen.findByText(/microphone permission was denied/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /stop & view metrics/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/mic active/i)).not.toBeInTheDocument()
    expect(screen.getByText('30s')).toBeInTheDocument()
    expect(document.getElementById('booth-topic-text')?.textContent).toBe(topicBeforeDeny)
    expect(deniedMocks.mediaRecorders).toHaveLength(0)
    deniedView.unmount()

    const liveMocks = setupAudioAndMicMocks()
    const { unmount } = render(<SpeakerBooth />)
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await screen.findByText(/rec: recording live/i)

    unmount()
    expect(liveMocks.stopTrack).toHaveBeenCalledTimes(1)
    expect(liveMocks.closeAudioCtx).toHaveBeenCalledTimes(1)
  })

  it('connects Web Audio waveform analyser, resumes suspended AudioContext, and runs visualizer frames', async () => {
    const {
      getUserMediaMock,
      resumeAudioCtx,
      createMediaStreamSourceSpy,
      createAnalyserSpy,
      getByteTimeDomainDataSpy,
      getByteFrequencyDataSpy,
    } = setupAudioAndMicMocks({ suspendedAudioCtx: true })

    const user = userEvent.setup()
    render(<SpeakerBooth />)

    expect(getUserMediaMock).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await waitFor(() => expect(getUserMediaMock).toHaveBeenCalledWith({ audio: true }))

    expect(resumeAudioCtx).toHaveBeenCalledTimes(1)
    expect(createMediaStreamSourceSpy).toHaveBeenCalledTimes(1)
    expect(createAnalyserSpy).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(getByteTimeDomainDataSpy).toHaveBeenCalled()
      expect(getByteFrequencyDataSpy).toHaveBeenCalled()
    })
  })

  it('handles missing microphone, insecure context, and mid-session mic interruption clearly', async () => {
    setupAudioAndMicMocks({ missingMic: true })
    const user = userEvent.setup()

    const { unmount } = render(<SpeakerBooth />)
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    expect(await screen.findByText(/no microphone device was found/i)).toBeInTheDocument()
    unmount()

    const origSecureDesc = Object.getOwnPropertyDescriptor(window, 'isSecureContext')
    Object.defineProperty(window, 'isSecureContext', { configurable: true, value: false })
    try {
      setupAudioAndMicMocks({ unsupportedMic: true })
      const view = render(<SpeakerBooth />)
      await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
      expect(
        await screen.findByText(/microphone access requires https or localhost/i),
      ).toBeInTheDocument()
      view.unmount()
    } finally {
      if (origSecureDesc) {
        Object.defineProperty(window, 'isSecureContext', origSecureDesc)
      } else {
        Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true })
      }
    }

    const liveMocks = setupAudioAndMicMocks()
    render(<SpeakerBooth />)
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await screen.findByText(/rec: recording live/i)

    act(() => {
      liveMocks.getTracks()[0]?.onended?.()
    })

    expect(
      await screen.findByText(/microphone input was interrupted or disconnected mid-session/i),
    ).toBeInTheDocument()
    expect(screen.getByText(/microphone interrupted/i)).toBeInTheDocument()
  })

  it('auto-completes when the 30-second countdown finishes, preserves duration, uploads audio, and cleans up media resources', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    try {
      const { stopTrack, closeAudioCtx, getTracks } = setupAudioAndMicMocks()
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            transcript: 'Consistent practice builds calm clarity under pressure',
            status: 'completed',
            language: 'en',
            duration_seconds: 30.0,
            model: 'base.en',
            word_count: 7,
            message: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

      const user = userEvent.setup()
      render(<SpeakerBooth />)

      await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
      await waitFor(() => expect(screen.getByText(/rec: recording live/i)).toBeInTheDocument())

      act(() => {
        vi.advanceTimersByTime(30_250)
      })

      expect(await screen.findByText(/session complete/i)).toBeInTheDocument()
      expect(screen.getByText(/session complete — microphone released/i)).toBeInTheDocument()
      expect(screen.getByText('30s')).toBeInTheDocument()
      expect(
        await screen.findByDisplayValue(
          'Consistent practice builds calm clarity under pressure',
        ),
      ).toBeInTheDocument()
      expect(stopTrack).toHaveBeenCalledTimes(1)
      expect(closeAudioCtx).toHaveBeenCalledTimes(1)
      expect(getTracks()[0]?.onended).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('preserves transcript across AI errors, blocks duplicate in-flight AI requests, and resets cleanly for repeated sessions', async () => {
    const { stopTrack, closeAudioCtx } = setupAudioAndMicMocks()
    let resolveDelayedFetch!: (value: Response) => void
    const delayedFetchPromise = new Promise<Response>((resolve) => {
      resolveDelayedFetch = resolve
    })

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            transcript: 'Practice turns complex technical ideas into clear stories',
            status: 'completed',
            language: 'en',
            duration_seconds: 4.0,
            model: 'base.en',
            word_count: 8,
            message: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: 'AI_TIMEOUT',
              message: 'The AI service timed out while analyzing your transcript.',
            },
          }),
          { status: 504, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockImplementationOnce(() => delayedFetchPromise)
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            transcript: 'Second session recording transcribed cleanly too',
            status: 'completed',
            language: 'en',
            duration_seconds: 3.5,
            model: 'base.en',
            word_count: 6,
            message: null,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

    const user = userEvent.setup()
    render(<SpeakerBooth />)

    const topicEl = () => document.getElementById('booth-topic-text')?.textContent ?? ''
    const firstTopic = topicEl()
    expect(SPEAKER_BOOTH_TOPICS).toContain(firstTopic)

    // Session 1
    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await screen.findByText(/rec: recording live/i)
    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))

    expect(
      await screen.findByDisplayValue(
        'Practice turns complex technical ideas into clear stories',
      ),
    ).toBeInTheDocument()

    // 1st AI click hits timeout/error response
    await user.click(screen.getByRole('button', { name: /get ai speaking review/i }))
    expect(
      await screen.findByText(/the ai service timed out while analyzing your transcript/i),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/spoken transcript/i)).toHaveValue(
      'Practice turns complex technical ideas into clear stories',
    )

    // Retry AI Review clicked twice rapidly -> only 1 additional fetch request sent
    const retryAiBtn = screen.getByRole('button', { name: /retry ai review/i })
    await user.click(retryAiBtn)
    await user.click(screen.getByRole('button', { name: /reviewing transcript/i }))
    expect(fetchSpy).toHaveBeenCalledTimes(3)

    await act(async () => {
      resolveDelayedFetch(
        new Response(
          JSON.stringify({
            overall_feedback: 'Retry succeeded with actionable feedback.',
            topic_relevance: 'Relevant.',
            clarity: 'Clear.',
            structure: 'Strong.',
            reasoning: 'Logical.',
            vocabulary: 'Natural.',
            strengths: ['Strong narrative arc'],
            improvements: ['Pause briefly before key takeaways'],
            better_answer_suggestion: 'State the concrete impact in your final sentence.',
            next_practice: 'Practice pausing for one beat before your summary.',
            metrics_context: { word_count: 8, duration_seconds: 1, estimated_wpm: 240 },
            disclaimer: 'Transcript-based coaching only.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
    })

    expect(
      await screen.findByText(/retry succeeded with actionable feedback/i),
    ).toBeInTheDocument()

    // Try Again keeps topic and starts Session 2 cleanly
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(topicEl()).toBe(firstTopic)

    await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
    await screen.findByText(/rec: recording live/i)
    await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))

    expect(
      await screen.findByDisplayValue('Second session recording transcribed cleanly too'),
    ).toBeInTheDocument()
    expect(stopTrack).toHaveBeenCalledTimes(2)
    expect(closeAudioCtx).toHaveBeenCalledTimes(2)

    // Practice New Topic rotates topic
    await user.click(screen.getByRole('button', { name: /practice new topic/i }))
    expect(topicEl()).not.toBe(firstTopic)
    expect(SPEAKER_BOOTH_TOPICS).toContain(topicEl())
  })

  it('does not start recording or timer before getUserMedia resolves and blocks duplicate pending/active starts', async () => {
    let resolveMic!: (stream: MediaStream) => void
    const pendingPromise = new Promise<MediaStream>((resolve) => {
      resolveMic = resolve
    })
    const mocks = setupAudioAndMicMocks({ pendingMicPromise: pendingPromise })
    const user = userEvent.setup()

    render(<SpeakerBooth />)

    const startBtn = screen.getByRole('button', { name: /start 30s challenge/i })
    await user.click(startBtn)

    expect(mocks.getUserMediaMock).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/awaiting browser permission/i)).toBeInTheDocument()
    expect(screen.queryByText(/mic active/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /stop & view metrics/i })).not.toBeInTheDocument()
    expect(screen.getByText('30s')).toBeInTheDocument()
    expect(mocks.mediaRecorders).toHaveLength(0)

    await user.click(startBtn)
    expect(mocks.getUserMediaMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveMic(mocks.mockStream)
    })

    expect(await screen.findByText(/rec: recording live/i)).toBeInTheDocument()
    expect(screen.getByText(/mic active/i)).toBeInTheDocument()
    expect(mocks.mediaRecorders).toHaveLength(1)
    expect(mocks.mediaRecorders[0].stream).toBe(mocks.mockStream)
  })

  it('captures MediaRecorder chunks, disconnects Web Audio on finish, reflects quiet equalizer bars, and handles failed MediaRecorder.start', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    try {
      const silentMocks = setupAudioAndMicMocks({ silentAudio: true })
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            transcript: '',
            status: 'no_speech',
            language: 'en',
            duration_seconds: 5.0,
            model: 'base.en',
            word_count: 0,
            message: 'No speech detected.',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )

      const user = userEvent.setup()
      const firstView = render(<SpeakerBooth />)

      await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
      await waitFor(() => expect(screen.getByText(/rec: recording live/i)).toBeInTheDocument())

      const recorder = silentMocks.mediaRecorders[0]
      expect(recorder.state).toBe('recording')

      act(() => {
        recorder.ondataavailable?.({
          data: new Blob([new Uint8Array(2048)], { type: 'audio/webm' }),
        })
      })

      act(() => {
        vi.advanceTimersByTime(5_100)
      })
      expect(document.getElementById('booth-timer')?.textContent).toBe('25s')

      const eqSpans = Array.from(
        document.querySelectorAll('#booth-eq-bars span'),
      ) as HTMLElement[]
      expect(eqSpans.every((el) => el.style.height === '12px')).toBe(true)

      await user.click(screen.getByRole('button', { name: /stop & view metrics/i }))
      expect(recorder.stop).toHaveBeenCalledTimes(1)
      expect(silentMocks.disconnectSource).toHaveBeenCalledTimes(1)
      expect(silentMocks.disconnectAnalyser).toHaveBeenCalledTimes(1)
      expect(silentMocks.closeAudioCtx).toHaveBeenCalledTimes(1)
      expect(silentMocks.stopTrack).toHaveBeenCalledTimes(1)
      expect(await screen.findByText(/captured \(2 kb\) · released/i)).toBeInTheDocument()
      expect(screen.getByLabelText(/spoken transcript/i)).toHaveValue('')
      firstView.unmount()

      const failRecorderMocks = setupAudioAndMicMocks({ failMediaRecorderStart: true })
      render(<SpeakerBooth />)
      await user.click(screen.getByRole('button', { name: /start 30s challenge/i }))
      expect(
        await screen.findByText(/unable to start microphone audio recording/i),
      ).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /stop & view metrics/i })).not.toBeInTheDocument()
      expect(failRecorderMocks.stopTrack).toHaveBeenCalledTimes(1)
      expect(failRecorderMocks.closeAudioCtx).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })
})
