import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
} from 'lucide-react'
import {
  requestSpeakerBoothReview,
  type SpeakerBoothReviewResponsePayload,
} from '../api/ai'
import { ApiClientError } from '../api/client'
import {
  computeSpeakerMetrics,
  pickRandomTopic,
  SESSION_DURATION_SECONDS,
  type CalculatedMetrics,
} from '../data/speakerBooth'
import './speakerBooth.css'

export type MicPermissionState =
  | 'idle'
  | 'requesting'
  | 'granted'
  | 'denied'
  | 'unsupported'
  | 'error'
  | 'interrupted'

export type SessionPhase = 'idle' | 'recording' | 'completed'

interface SpeechRecognitionAlternativeLike {
  transcript: string
}

interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string
}

interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export default function SpeakerBooth() {
  const [topic, setTopic] = useState<string>(() => pickRandomTopic())
  const [phase, setPhase] = useState<SessionPhase>('idle')
  const [secondsLeft, setSecondsLeft] = useState<number>(SESSION_DURATION_SECONDS)
  const [micState, setMicState] = useState<MicPermissionState>(() => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return 'unsupported'
    }
    return 'idle'
  })
  const [micNotice, setMicNotice] = useState<string>('')
  const [speechSupported] = useState<boolean>(() =>
    Boolean(getSpeechRecognitionCtor()),
  )
  const [speechNotice, setSpeechNotice] = useState<string>('')
  const [finalTranscript, setFinalTranscript] = useState<string>('')
  const [interimTranscript, setInterimTranscript] = useState<string>('')
  const [eqLevels, setEqLevels] = useState<number[]>(() => Array(8).fill(12))
  const [hasLiveSignal, setHasLiveSignal] = useState<boolean>(false)
  const [completedMetrics, setCompletedMetrics] =
    useState<CalculatedMetrics | null>(null)

  const [aiReview, setAiReview] =
    useState<SpeakerBoothReviewResponsePayload | null>(null)
  const [aiLoading, setAiLoading] = useState<boolean>(false)
  const [aiError, setAiError] = useState<string | null>(null)

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const timerIdRef = useRef<number | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const aiAbortRef = useRef<AbortController | null>(null)

  const isRecordingRef = useRef<boolean>(false)
  const startTimestampRef = useRef<number>(0)
  const finalTranscriptRef = useRef<string>('')
  const interimTranscriptRef = useRef<string>('')
  const micActiveSessionRef = useRef<boolean>(false)
  const pauseStatsRef = useRef({
    totalFrames: 0,
    audibleFrames: 0,
    hasSpokenOnce: false,
    silenceStartedAt: null as number | null,
    pauseCount: 0,
  })
  const topicRef = useRef<string>(topic)

  useEffect(() => {
    topicRef.current = topic
  }, [topic])

  const drawFlatBaseline = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const { width, height } = canvas
    ctx.clearRect(0, 0, width, height)
    ctx.beginPath()
    ctx.strokeStyle = 'rgba(224, 79, 38, 0.35)'
    ctx.lineWidth = 2
    ctx.moveTo(0, height / 2)
    ctx.lineTo(width, height / 2)
    ctx.stroke()
  }, [])

  const teardownMediaAndTimers = useCallback(() => {
    isRecordingRef.current = false
    if (timerIdRef.current !== null) {
      window.clearInterval(timerIdRef.current)
      timerIdRef.current = null
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null
        recognitionRef.current.onresult = null
        recognitionRef.current.onerror = null
        recognitionRef.current.stop()
      } catch {
        // Ignore stop errors if recognition never started.
      }
      recognitionRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        track.onended = null
        track.stop()
      })
      streamRef.current = null
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
    analyserRef.current = null
    setHasLiveSignal(false)
    setEqLevels(Array(8).fill(12))
  }, [])

  useEffect(() => {
    drawFlatBaseline()
    return () => {
      teardownMediaAndTimers()
      aiAbortRef.current?.abort()
    }
  }, [drawFlatBaseline, teardownMediaAndTimers])

  const finishSession = useCallback(
    (elapsedOverride?: number) => {
      if (!isRecordingRef.current) return
      const elapsedSeconds =
        elapsedOverride ??
        Math.min(
          SESSION_DURATION_SECONDS,
          Math.max(1, Math.round((Date.now() - startTimestampRef.current) / 1000)),
        )

      const capturedFinal = finalTranscriptRef.current
      const capturedInterim = interimTranscriptRef.current
      const micWasActive = micActiveSessionRef.current
      const pauseSnapshot = { ...pauseStatsRef.current }

      teardownMediaAndTimers()
      drawFlatBaseline()

      const calculated = computeSpeakerMetrics({
        topic: topicRef.current,
        finalTranscript: capturedFinal,
        interimTranscript: capturedInterim,
        durationSeconds: elapsedSeconds,
        speechSupported: Boolean(getSpeechRecognitionCtor()),
        micActiveDuringSession: micWasActive,
        pauseCount: pauseSnapshot.pauseCount,
        totalFrames: pauseSnapshot.totalFrames,
        audibleFrames: pauseSnapshot.audibleFrames,
      })

      setSecondsLeft(Math.max(0, SESSION_DURATION_SECONDS - elapsedSeconds))
      setCompletedMetrics(calculated)
      setPhase('completed')
    },
    [drawFlatBaseline, teardownMediaAndTimers],
  )

  const startVisualizerLoop = useCallback(() => {
    const analyser = analyserRef.current
    const canvas = canvasRef.current
    if (!analyser || !canvas) return

    const timeData = new Uint8Array(analyser.fftSize)
    const freqData = new Uint8Array(analyser.frequencyBinCount)
    let lastEqUpdate = 0

    const renderFrame = (now: number) => {
      if (!isRecordingRef.current || !analyserRef.current) return

      analyser.getByteTimeDomainData(timeData)
      analyser.getByteFrequencyData(freqData)

      // Compute RMS vocal energy from real mic time-domain samples
      let sumSquares = 0
      for (let i = 0; i < timeData.length; i += 1) {
        const normalized = (timeData[i] - 128) / 128
        sumSquares += normalized * normalized
      }
      const rms = Math.sqrt(sumSquares / timeData.length)
      const isAudible = rms > 0.025

      pauseStatsRef.current.totalFrames += 1
      if (isAudible) {
        pauseStatsRef.current.audibleFrames += 1
        if (
          pauseStatsRef.current.hasSpokenOnce &&
          pauseStatsRef.current.silenceStartedAt !== null
        ) {
          const silenceMs = now - pauseStatsRef.current.silenceStartedAt
          if (silenceMs >= 800) {
            pauseStatsRef.current.pauseCount += 1
          }
        }
        pauseStatsRef.current.hasSpokenOnce = true
        pauseStatsRef.current.silenceStartedAt = null
      } else if (
        pauseStatsRef.current.hasSpokenOnce &&
        pauseStatsRef.current.silenceStartedAt === null
      ) {
        pauseStatsRef.current.silenceStartedAt = now
      }

      // Paint real waveform onto canvas
      const ctx = canvas.getContext('2d')
      if (ctx) {
        const { width, height } = canvas
        ctx.clearRect(0, 0, width, height)

        const gradient = ctx.createLinearGradient(0, 0, width, 0)
        gradient.addColorStop(0, '#e04f26')
        gradient.addColorStop(0.5, '#ff8e6b')
        gradient.addColorStop(1, '#e04f26')

        ctx.beginPath()
        ctx.lineWidth = 2.5
        ctx.strokeStyle = gradient

        const sliceWidth = width / timeData.length
        let x = 0
        for (let i = 0; i < timeData.length; i += 1) {
          const v = timeData[i] / 128.0
          const y = (v * height) / 2
          if (i === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
          x += sliceWidth
        }
        ctx.stroke()
      }

      // Throttle equalizer React updates (~15fps)
      if (now - lastEqUpdate > 65) {
        lastEqUpdate = now
        const bandSize = Math.max(1, Math.floor(freqData.length / 8))
        const nextBars = Array.from({ length: 8 }, (_, idx) => {
          let sum = 0
          const start = idx * bandSize
          for (let j = 0; j < bandSize; j += 1) {
            sum += freqData[start + j] ?? 0
          }
          const avg = sum / bandSize
          return Math.max(12, Math.min(100, Math.round((avg / 255) * 100)))
        })
        setEqLevels(nextBars)
      }

      rafIdRef.current = requestAnimationFrame(renderFrame)
    }

    rafIdRef.current = requestAnimationFrame(renderFrame)
  }, [])

  const startSpeechRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setSpeechNotice(
        'Live speech-to-text is unavailable in this browser. Your timer and microphone waveform remain active.',
      )
      return
    }

    const recognition = new Ctor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let newlyFinal = ''
      let latestInterim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i]
        const text = res?.[0]?.transcript ?? ''
        if (res.isFinal) {
          newlyFinal += `${text} `
        } else {
          latestInterim += text
        }
      }
      if (newlyFinal.trim()) {
        finalTranscriptRef.current =
          `${finalTranscriptRef.current} ${newlyFinal}`.trim()
        setFinalTranscript(finalTranscriptRef.current)
      }
      interimTranscriptRef.current = latestInterim.trim()
      setInterimTranscript(interimTranscriptRef.current)
    }

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const code = event.error
      if (code === 'no-speech') {
        setSpeechNotice('Listening… speak clearly into your microphone.')
        return
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setSpeechNotice('Speech recognition permission was blocked by the browser.')
        recognition.onend = null
        return
      }
      if (code === 'audio-capture') {
        setSpeechNotice('Speech recognition could not access an audio input device.')
        recognition.onend = null
        return
      }
      if (code !== 'aborted') {
        setSpeechNotice(`Speech transcription notice: ${code}.`)
      }
    }

    recognition.onend = () => {
      if (!isRecordingRef.current) return
      try {
        recognition.start()
      } catch {
        // Browser prevented automatic restart; keep session running without crashing.
      }
    }

    try {
      recognition.start()
      recognitionRef.current = recognition
      setSpeechNotice('')
    } catch {
      setSpeechNotice('Could not start browser speech transcription.')
    }
  }, [])

  const handleStartChallenge = async () => {
    if (isRecordingRef.current) return

    aiAbortRef.current?.abort()
    setAiReview(null)
    setAiError(null)
    setCompletedMetrics(null)

    const nextTopic = pickRandomTopic(topic)
    setTopic(nextTopic)
    topicRef.current = nextTopic

    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    setFinalTranscript('')
    setInterimTranscript('')
    setSpeechNotice('')
    setMicNotice('')
    pauseStatsRef.current = {
      totalFrames: 0,
      audibleFrames: 0,
      hasSpokenOnce: false,
      silenceStartedAt: null,
      pauseCount: 0,
    }

    // Request real microphone access ONLY on user start action
    let stream: MediaStream | null = null
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicState('unsupported')
      setMicNotice(
        'This browser does not support navigator.mediaDevices.getUserMedia. Continuing in timer-only practice mode without live waveform.',
      )
      micActiveSessionRef.current = false
    } else {
      setMicState('requesting')
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        setMicState('granted')
        micActiveSessionRef.current = true
      } catch (err) {
        micActiveSessionRef.current = false
        const name = err instanceof DOMException ? err.name : ''
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setMicState('denied')
          setMicNotice(
            'Microphone permission was denied. Enable mic access in your browser settings to capture live waveform and speech, or continue in timer-only practice.',
          )
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setMicState('error')
          setMicNotice(
            'No microphone device was found. Connect a microphone to use live waveform and speech analysis.',
          )
        } else {
          setMicState('error')
          setMicNotice(
            'Unable to access microphone (it may be in use by another app). Continuing in timer-only mode.',
          )
        }
      }
    }

    isRecordingRef.current = true
    startTimestampRef.current = Date.now()
    setSecondsLeft(SESSION_DURATION_SECONDS)
    setPhase('recording')

    if (stream) {
      streamRef.current = stream
      stream.getTracks().forEach((track) => {
        track.onended = () => {
          if (!isRecordingRef.current) return
          micActiveSessionRef.current = false
          setMicState('interrupted')
          setMicNotice('Microphone input was interrupted or disconnected mid-session.')
          setHasLiveSignal(false)
          drawFlatBaseline()
        }
      })

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext
        const audioCtx = new AudioCtx()
        const source = audioCtx.createMediaStreamSource(stream)
        const analyser = audioCtx.createAnalyser()
        analyser.fftSize = 256
        source.connect(analyser)

        audioCtxRef.current = audioCtx
        analyserRef.current = analyser
        setHasLiveSignal(true)
        startVisualizerLoop()
      } catch {
        micActiveSessionRef.current = false
        setMicState('error')
        setMicNotice('Audio analyser initialization failed; continuing without live waveform.')
        drawFlatBaseline()
      }
    } else {
      drawFlatBaseline()
    }

    if (micActiveSessionRef.current || Boolean(getSpeechRecognitionCtor())) {
      if (micActiveSessionRef.current) {
        startSpeechRecognition()
      }
    }

    if (timerIdRef.current !== null) {
      window.clearInterval(timerIdRef.current)
    }
    timerIdRef.current = window.setInterval(() => {
      if (!isRecordingRef.current) return
      const elapsed = Math.floor((Date.now() - startTimestampRef.current) / 1000)
      const remaining = Math.max(0, SESSION_DURATION_SECONDS - elapsed)
      setSecondsLeft(remaining)
      if (remaining <= 0) {
        finishSession(SESSION_DURATION_SECONDS)
      }
    }, 250)
  }

  const handleReset = () => {
    aiAbortRef.current?.abort()
    teardownMediaAndTimers()
    drawFlatBaseline()
    finalTranscriptRef.current = ''
    interimTranscriptRef.current = ''
    setFinalTranscript('')
    setInterimTranscript('')
    setCompletedMetrics(null)
    setAiReview(null)
    setAiError(null)
    setSpeechNotice('')
    setMicNotice('')
    setSecondsLeft(SESSION_DURATION_SECONDS)
    setPhase('idle')
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setMicState('idle')
    }
  }

  const combinedTranscript = useMemo(
    () => `${finalTranscript} ${interimTranscript}`.trim(),
    [finalTranscript, interimTranscript],
  )

  const usableWordCount = useMemo(
    () => (combinedTranscript ? combinedTranscript.split(/\s+/).filter(Boolean).length : 0),
    [combinedTranscript],
  )

  const canRequestAiReview =
    phase === 'completed' &&
    completedMetrics !== null &&
    usableWordCount >= 5

  const handleRequestAiReview = async () => {
    if (!canRequestAiReview || !completedMetrics || aiLoading) return

    aiAbortRef.current?.abort()
    const controller = new AbortController()
    aiAbortRef.current = controller

    setAiLoading(true)
    setAiError(null)

    try {
      const review = await requestSpeakerBoothReview(
        {
          topic,
          transcript: combinedTranscript,
          duration_seconds: completedMetrics.durationSeconds,
          metrics: {
            word_count: completedMetrics.wordCount ?? usableWordCount,
            estimated_wpm: completedMetrics.estimatedWpm,
            filler_count: completedMetrics.fillerCount,
            filler_words: completedMetrics.fillerBreakdown.map(
              (item) => `${item.word} (${item.count})`,
            ),
            pause_count: completedMetrics.pauseCount,
            transcript_completeness: completedMetrics.transcriptCompleteness,
          },
        },
        controller.signal,
      )
      setAiReview(review)
    } catch (err) {
      setAiError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to fetch AI Speaking Coach feedback right now.',
      )
    } finally {
      setAiLoading(false)
    }
  }

  const micLabel = (() => {
    switch (micState) {
      case 'idle':
        return 'Microphone Ready'
      case 'requesting':
        return 'Requesting Mic Permission…'
      case 'granted':
        return phase === 'recording' ? 'REC: SPEECH ANALYSIS LIVE' : 'Microphone Checked'
      case 'denied':
        return 'Microphone Permission Denied'
      case 'unsupported':
        return 'Microphone Unsupported'
      case 'interrupted':
        return 'Microphone Interrupted'
      case 'error':
        return 'Microphone Unavailable'
    }
  })()

  return (
    <section className="destination-section speaker-booth-section" id="booth">
      <div className="speaker-booth-layout">
        <div className="booth-info-side">
          <span className="section-kicker booth-badge">
            STAGE ANXIETY ANNIHILATOR
          </span>

          <h2>
            The 30-Second
            <br />
            <span>Speaker Booth.</span>
          </h2>

          <p className="booth-lead">
            Ditch the speech jitters. Click &ldquo;Start 30s Challenge&rdquo;, get a
            spontaneous Gen-Z topic, speak for 30 seconds, and review real
            speaking metrics plus an optional Gemini AI Speaking Coach critique.
          </p>

          <ul className="booth-guarantees">
            <li>
              <Check size={17} />
              <span>
                <strong>Real-Time Waveform:</strong> Visualizes your actual
                browser microphone frequency and time-domain audio input.
              </span>
            </li>
            <li>
              <Check size={17} />
              <span>
                <strong>Measured &amp; Estimated Metrics:</strong> Tracks speaking
                duration, captured word count, estimated WPM, filler words, and
                audio pauses.
              </span>
            </li>
            <li>
              <Check size={17} />
              <span>
                <strong>AI Speaking Coach:</strong> Request structured Gemini
                feedback on topic relevance, clarity, structure, reasoning, and
                vocabulary after your turn.
              </span>
            </li>
          </ul>

          <p className="booth-privacy-note">
            Privacy &amp; Audio Handling: Microphone audio stays in browser
            memory to render the live waveform—raw audio files are never
            recorded or uploaded automatically.
          </p>
        </div>

        <div className="booth-console-side">
          <div className="console-header">
            <div className="console-status-group">
              <span
                id="recording-indicator"
                className={`pulse-dot-recording ${phase === 'recording' ? 'active' : ''}`}
                aria-hidden="true"
              />
              <span id="console-status" className="console-title">
                {phase === 'completed' ? 'Analysis Complete' : micLabel}
              </span>
            </div>

            <span className={`mic-state-pill mic-state-${micState}`}>
              {micState === 'granted' || micState === 'idle' || micState === 'requesting' ? (
                <Mic size={13} />
              ) : (
                <MicOff size={13} />
              )}
              {micState === 'idle'
                ? 'Permission asked on start'
                : micState === 'requesting'
                  ? 'Awaiting browser permission'
                  : micState === 'granted'
                    ? 'Mic active'
                    : micState === 'denied'
                      ? 'Mic denied'
                      : micState === 'interrupted'
                        ? 'Mic interrupted'
                        : micState === 'unsupported'
                          ? 'Mic unsupported'
                          : 'Mic error'}
            </span>
          </div>

          <div id="booth-topic-box" className="topic-box">
            <div className="topic-box-header">
              <span>YOUR IMPROMPTU TOPIC</span>
              {phase === 'idle' && (
                <button
                  type="button"
                  className="topic-shuffle-btn"
                  onClick={() => setTopic((prev) => pickRandomTopic(prev))}
                >
                  <Shuffle size={13} /> New topic
                </button>
              )}
            </div>
            <p id="booth-topic-text" className="topic-text">
              {phase === 'idle'
                ? 'Click "Start 30s Challenge" to generate a spontaneous topic — or preview/shuffle one now:'
                : topic}
            </p>
            {phase === 'idle' && (
              <p className="topic-preview-quote">&ldquo;{topic}&rdquo;</p>
            )}
          </div>

          <div className="visualizer-container">
            <canvas
              ref={canvasRef}
              id="booth-wave-canvas"
              width={540}
              height={120}
              aria-label="Real-time microphone audio waveform"
            />
            <span id="booth-timer" className="timer-overlay" aria-live="off">
              {secondsLeft}s
            </span>
            {!hasLiveSignal && (
              <span className="visualizer-caption">
                {phase === 'recording'
                  ? 'No live microphone signal — timer active'
                  : 'Live microphone waveform activates during recording'}
              </span>
            )}
          </div>

          <div
            id="booth-eq-bars"
            className={`equalizer-bars ${hasLiveSignal ? 'active' : ''}`}
            aria-hidden="true"
          >
            {eqLevels.map((level, idx) => (
              <span key={idx} style={{ height: `${Math.max(12, Math.round(level * 0.34))}px` }} />
            ))}
          </div>

          {phase === 'recording' && (
            <div id="booth-live-stream-box" className="booth-live-stream-box">
              <span className="live-stream-badge">
                LIVE SPEECH TRANSCRIPTION
              </span>
              {speechSupported ? (
                <p id="booth-live-stream-text" aria-live="polite">
                  {finalTranscript && <span>{finalTranscript} </span>}
                  {interimTranscript && (
                    <em className="interim-transcript">{interimTranscript}</em>
                  )}
                  {!finalTranscript && !interimTranscript && (
                    <span className="transcript-placeholder">
                      Listening for your voice… Start speaking on your topic!
                    </span>
                  )}
                </p>
              ) : (
                <p className="transcript-placeholder">
                  Live speech-to-text is not supported in this browser. Continue
                  speaking—your 30s timer and live microphone waveform are active.
                </p>
              )}
            </div>
          )}

          {(micNotice || speechNotice) && (
            <div className="booth-notice" role="status">
              <AlertTriangle size={15} />
              <span>{micNotice || speechNotice}</span>
            </div>
          )}

          <div className="console-footer">
            {phase === 'idle' && (
              <button
                id="btn-booth-action"
                type="button"
                className="primary-button booth-primary-btn"
                onClick={() => void handleStartChallenge()}
              >
                <Mic size={16} /> Start 30s Challenge
              </button>
            )}

            {phase === 'recording' && (
              <button
                id="btn-booth-action"
                type="button"
                className="booth-stop-btn"
                onClick={() => finishSession()}
              >
                <Square size={15} /> Stop &amp; View Metrics
              </button>
            )}

            {phase === 'completed' && (
              <button
                id="btn-booth-reset"
                type="button"
                className="primary-button booth-primary-btn"
                onClick={handleReset}
              >
                <RotateCcw size={16} /> Try Again
              </button>
            )}
          </div>
        </div>
      </div>

      {phase === 'completed' && completedMetrics && (
        <div
          id="booth-scorecard"
          className="scorecard-panel"
          aria-live="polite"
        >
          <div className="scorecard-header">
            <div>
              <span className="section-kicker">SPEECH COMPLETED</span>
              <h3>Session Diagnostic &amp; Metrics</h3>
              <p className="scorecard-topic-line">
                Topic: <strong>{topic}</strong>
              </p>
            </div>
            <div className="scorecard-actions">
              <a
                href="https://chat.whatsapp.com/DP8whg5bU2RAB50nalQCEU?mode=ac_t"
                target="_blank"
                rel="noopener noreferrer"
                className="ghost-button booth-share-link"
              >
                Share on WhatsApp <ArrowUpRight size={15} />
              </a>
              <button
                type="button"
                className="ghost-button"
                onClick={handleReset}
              >
                <RotateCcw size={14} /> Practice New Topic
              </button>
            </div>
          </div>

          <div className="score-grid">
            <div className="score-stat-card">
              <span className="stat-tag">MEASURED</span>
              <strong>{completedMetrics.durationSeconds}s</strong>
              <span>Speaking duration (of {SESSION_DURATION_SECONDS}s)</span>
            </div>

            <div className="score-stat-card">
              <span className="stat-tag">
                {completedMetrics.wordCount !== null ? 'MEASURED' : 'UNAVAILABLE'}
              </span>
              <strong>
                {completedMetrics.wordCount !== null
                  ? completedMetrics.wordCount
                  : 'N/A'}
              </strong>
              <span>Captured words</span>
            </div>

            <div className="score-stat-card">
              <span className="stat-tag">ESTIMATE</span>
              <strong>
                {completedMetrics.estimatedWpm !== null
                  ? `~${completedMetrics.estimatedWpm} WPM`
                  : 'N/A'}
              </strong>
              <span>Estimated speaking pace</span>
            </div>

            <div className="score-stat-card">
              <span className="stat-tag">MEASURED</span>
              <strong>{completedMetrics.fillerCount}</strong>
              <span>
                Filler words
                {completedMetrics.fillerBreakdown.length > 0
                  ? ` (${completedMetrics.fillerBreakdown
                      .map((item) => `"${item.word}"×${item.count}`)
                      .join(', ')})`
                  : ''}
              </span>
            </div>

            <div className="score-stat-card">
              <span className="stat-tag">
                {completedMetrics.pauseCount !== null ? 'MEASURED' : 'UNAVAILABLE'}
              </span>
              <strong>
                {completedMetrics.pauseCount !== null
                  ? `${completedMetrics.pauseCount}`
                  : 'N/A'}
              </strong>
              <span>
                Audio pauses (&ge;0.8s)
                {completedMetrics.audibleVoicePercent !== null
                  ? ` · ${completedMetrics.audibleVoicePercent}% voice activity`
                  : ''}
              </span>
            </div>

            <div className="score-stat-card">
              <span className="stat-tag">TRANSCRIPT</span>
              <strong className="stat-capitalize">
                {completedMetrics.transcriptCompleteness}
              </strong>
              <span>Transcript completeness</span>
            </div>
          </div>

          <div className="booth-local-feedback">
            <strong>{completedMetrics.localSummaryTitle}</strong>
            <p>{completedMetrics.localSummaryDetail}</p>
            <small>
              Note: Measured metrics and pace estimates are automated browser
              calculations for self-practice—not certified speaking or
              pronunciation assessments.
            </small>
          </div>

          <div id="score-transcript-card" className="transcript-card">
            <span>CAPTURED TRANSCRIPT</span>
            <p id="score-transcript-body">
              {combinedTranscript
                ? combinedTranscript
                : speechSupported
                  ? '(No audible words were transcribed during this session.)'
                  : '(Live transcription is not supported in this browser.)'}
            </p>
          </div>

          <div className="ai-coach-panel">
            <div className="ai-coach-header">
              <div>
                <span className="section-kicker">GEMINI AI SPEAKING COACH</span>
                <h4>Qualitative Speech Structure &amp; Clarity Review</h4>
                <p>
                  Analyzes your captured transcript and timing context—never
                  guesses acoustic voice tone or pronunciation.
                </p>
              </div>
              <button
                type="button"
                className="primary-button"
                disabled={!canRequestAiReview || aiLoading}
                onClick={() => void handleRequestAiReview()}
              >
                {aiLoading ? (
                  <>
                    <Loader2 size={16} className="spin" /> Reviewing transcript…
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />{' '}
                    {aiReview ? 'Refresh AI Review' : 'Get AI Speaking Review'}
                  </>
                )}
              </button>
            </div>

            {!canRequestAiReview && (
              <p className="ai-coach-disabled-note" role="status">
                {!speechSupported
                  ? 'A transcript-based AI review cannot be produced because browser speech transcription is unavailable here.'
                  : 'At least 5 captured words are required before requesting a transcript-based AI Speaking Coach review. Try another speaking attempt with your microphone unmuted.'}
              </p>
            )}

            {aiError && (
              <div className="booth-notice booth-notice-error" role="alert">
                <AlertTriangle size={16} />
                <span>{aiError}</span>
              </div>
            )}

            {aiReview && (
              <div className="ai-coach-results">
                <div className="ai-coach-overview">
                  <strong>Overall Coaching Feedback</strong>
                  <p>{aiReview.overall_feedback}</p>
                </div>

                <div className="ai-coach-dimensions">
                  <div>
                    <span>Topic Relevance</span>
                    <p>{aiReview.topic_relevance}</p>
                  </div>
                  <div>
                    <span>Clarity of Explanation</span>
                    <p>{aiReview.clarity}</p>
                  </div>
                  <div>
                    <span>Structure &amp; Organisation</span>
                    <p>{aiReview.structure}</p>
                  </div>
                  <div>
                    <span>Quality of Reasoning</span>
                    <p>{aiReview.reasoning}</p>
                  </div>
                  <div>
                    <span>Vocabulary &amp; Word Choice</span>
                    <p>{aiReview.vocabulary}</p>
                  </div>
                </div>

                <div className="ai-coach-lists">
                  <div>
                    <h5>Strengths</h5>
                    <ul>
                      {aiReview.strengths.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h5>Specific Improvements</h5>
                    <ul>
                      {aiReview.improvements.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="ai-coach-suggestion">
                  <span>SUGGESTED STRONGER RESPONSE</span>
                  <p>{aiReview.better_answer_suggestion}</p>
                </div>

                <div className="ai-coach-next">
                  <span>NEXT PRACTICE DRILL</span>
                  <p>{aiReview.next_practice}</p>
                </div>

                <p className="ai-coach-disclaimer">
                  Context sent: {aiReview.metrics_context.word_count} words ·{' '}
                  {aiReview.metrics_context.duration_seconds}s
                  {aiReview.metrics_context.estimated_wpm !== null
                    ? ` · ~${aiReview.metrics_context.estimated_wpm} WPM`
                    : ''}{' '}
                  — {aiReview.disclaimer}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
