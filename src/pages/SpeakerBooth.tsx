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
import { transcribeSpeakerBoothAudio } from '../api/speakerBooth'
import {
  computeSpeakerMetrics,
  pickRandomTopic,
  SESSION_DURATION_SECONDS,
  type CalculatedMetrics,
  type TranscriptionPhaseStatus,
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

interface CompletedSessionSnapshot {
  topic: string
  durationSeconds: number
  micActiveDuringSession: boolean
  mediaRecorderUsed: boolean
  recordedAudioBytes: number
  pauseCount: number
  totalFrames: number
  audibleFrames: number
  autoTranscript: string
}

function pickRecorderMimeType(): string | undefined {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return undefined
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ]
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime))
}

function countAlphanumericWords(text: string): number {
  const matches = text.trim().match(/[A-Za-z0-9']+/g)
  return matches ? matches.length : 0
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
  const [transcriptionStatus, setTranscriptionStatus] =
    useState<TranscriptionPhaseStatus>('idle')
  const [transcriptionNotice, setTranscriptionNotice] = useState<string>('')
  const [transcriptionModelUsed, setTranscriptionModelUsed] = useState<string | null>(
    null,
  )
  const [transcriptDraft, setTranscriptDraft] = useState<string>('')
  const [eqLevels, setEqLevels] = useState<number[]>(() => Array(8).fill(12))
  const [hasLiveSignal, setHasLiveSignal] = useState<boolean>(false)
  const [sessionSnapshot, setSessionSnapshot] =
    useState<CompletedSessionSnapshot | null>(null)

  const [aiReview, setAiReview] =
    useState<SpeakerBoothReviewResponsePayload | null>(null)
  const [aiLoading, setAiLoading] = useState<boolean>(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [recorderState, setRecorderState] = useState<
    'idle' | 'recording' | 'stopped' | 'error'
  >('idle')

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recorderMimeTypeRef = useRef<string>('audio/webm')
  const recordedChunksRef = useRef<Blob[]>([])
  const recordedBytesRef = useRef<number>(0)
  const recordedAudioBlobRef = useRef<Blob | null>(null)
  const recorderStopResolverRef = useRef<(() => void) | null>(null)
  const recorderStopTimeoutRef = useRef<number | null>(null)

  const audioCtxRef = useRef<AudioContext | null>(null)
  const mediaSourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const timerIdRef = useRef<number | null>(null)
  const rafIdRef = useRef<number | null>(null)
  const transcriptionAbortRef = useRef<AbortController | null>(null)
  const aiAbortRef = useRef<AbortController | null>(null)
  const aiInFlightRef = useRef<boolean>(false)

  const isMountedRef = useRef<boolean>(true)
  const sessionRunIdRef = useRef<number>(0)
  const startingRef = useRef<boolean>(false)
  const isRecordingRef = useRef<boolean>(false)
  const startTimestampRef = useRef<number>(0)
  const micActiveSessionRef = useRef<boolean>(false)
  const mediaRecorderUsedRef = useRef<boolean>(false)
  const pauseStatsRef = useRef({
    totalFrames: 0,
    audibleFrames: 0,
    hasSpokenOnce: false,
    silenceStartedAt: null as number | null,
    pauseCount: 0,
  })
  const topicRef = useRef<string>(topic)
  const activeSessionTopicRef = useRef<string>(topic)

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

  const clearPendingRecorderStop = useCallback(() => {
    if (recorderStopTimeoutRef.current !== null) {
      window.clearTimeout(recorderStopTimeoutRef.current)
      recorderStopTimeoutRef.current = null
    }
    const resolver = recorderStopResolverRef.current
    recorderStopResolverRef.current = null
    resolver?.()
  }, [])

  const stopMediaRecorderInstance = useCallback(
    (discardHandlers: boolean) => {
      const recorder = mediaRecorderRef.current
      if (!recorder) return
      mediaRecorderRef.current = null
      if (discardHandlers) {
        recorder.ondataavailable = null
        recorder.onerror = null
        recorder.onstop = null
        clearPendingRecorderStop()
      }
      try {
        if (recorder.state !== 'inactive') {
          if (
            typeof recorder.requestData === 'function' &&
            recorder.state === 'recording'
          ) {
            try {
              recorder.requestData()
            } catch {
              // Some implementations throw if requestData is called just before stop.
            }
          }
          recorder.stop()
        } else if (!discardHandlers) {
          clearPendingRecorderStop()
        }
      } catch {
        clearPendingRecorderStop()
      }
      if (discardHandlers) {
        setRecorderState('idle')
      } else {
        setRecorderState('stopped')
      }
    },
    [clearPendingRecorderStop],
  )

  const teardownMediaAndTimers = useCallback(
    (options?: { discardRecordedChunks?: boolean }) => {
      const discard = Boolean(options?.discardRecordedChunks)
      isRecordingRef.current = false
      if (timerIdRef.current !== null) {
        window.clearInterval(timerIdRef.current)
        timerIdRef.current = null
      }
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
      stopMediaRecorderInstance(discard)
      if (discard) {
        recordedChunksRef.current = []
        recordedBytesRef.current = 0
        recordedAudioBlobRef.current = null
      }
      if (mediaSourceRef.current) {
        try {
          mediaSourceRef.current.disconnect()
        } catch {
          // Ignore disconnect errors.
        }
        mediaSourceRef.current = null
      }
      if (analyserRef.current) {
        try {
          analyserRef.current.disconnect()
        } catch {
          // Ignore disconnect errors.
        }
        analyserRef.current = null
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
      setHasLiveSignal(false)
      setEqLevels(Array(8).fill(12))
    },
    [stopMediaRecorderInstance],
  )

  useEffect(() => {
    isMountedRef.current = true
    drawFlatBaseline()
    return () => {
      isMountedRef.current = false
      sessionRunIdRef.current += 1
      clearPendingRecorderStop()
      teardownMediaAndTimers({ discardRecordedChunks: true })
      transcriptionAbortRef.current?.abort()
      transcriptionAbortRef.current = null
      aiAbortRef.current?.abort()
      aiAbortRef.current = null
    }
  }, [clearPendingRecorderStop, drawFlatBaseline, teardownMediaAndTimers])

  const uploadAndTranscribeBlob = useCallback(
    async (audioBlob: Blob, runId: number) => {
      transcriptionAbortRef.current?.abort()
      const controller = new AbortController()
      transcriptionAbortRef.current = controller

      setTranscriptionStatus('transcribing')
      setTranscriptionNotice('')
      setTranscriptionModelUsed(null)

      try {
        const result = await transcribeSpeakerBoothAudio(audioBlob, controller.signal)
        if (
          !isMountedRef.current ||
          sessionRunIdRef.current !== runId ||
          controller.signal.aborted ||
          transcriptionAbortRef.current !== controller
        ) {
          return
        }

        const cleanTranscript = result.transcript.trim()
        setTranscriptionModelUsed(result.model)

        if (result.status === 'completed' && cleanTranscript.length > 0) {
          setTranscriptionStatus('completed')
          setTranscriptionNotice('')
          setTranscriptDraft(cleanTranscript)
          setSessionSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  autoTranscript: cleanTranscript,
                }
              : prev,
          )
        } else {
          setTranscriptionStatus('no-speech')
          setTranscriptionNotice(
            result.message ||
              'No recognizable speech was detected in the recorded audio. Check your microphone input or enter your spoken transcript manually below.',
          )
          setTranscriptDraft('')
        }
      } catch (err) {
        if (
          !isMountedRef.current ||
          sessionRunIdRef.current !== runId ||
          controller.signal.aborted ||
          transcriptionAbortRef.current !== controller
        ) {
          return
        }
        const reason =
          err instanceof ApiClientError
            ? err.message
            : 'Audio transcription failed. Please enter your spoken transcript manually below.'
        setTranscriptionStatus('failed')
        setTranscriptionNotice(reason)
        setTranscriptDraft('')
      } finally {
        if (transcriptionAbortRef.current === controller) {
          transcriptionAbortRef.current = null
        }
      }
    },
    [],
  )

  const finishSession = useCallback(
    async (elapsedOverride?: number) => {
      if (!isRecordingRef.current) return
      const runId = sessionRunIdRef.current
      const elapsedSeconds =
        elapsedOverride ??
        Math.min(
          SESSION_DURATION_SECONDS,
          Math.max(1, Math.round((Date.now() - startTimestampRef.current) / 1000)),
        )

      const lockedTopic = activeSessionTopicRef.current
      const micWasActive = micActiveSessionRef.current
      const recorderUsed = mediaRecorderUsedRef.current
      const pauseSnapshot = { ...pauseStatsRef.current }

      let stopCompletedSync = false
      let stopPromise: Promise<void> | null = null
      const activeRecorder = mediaRecorderRef.current
      if (activeRecorder && activeRecorder.state !== 'inactive') {
        stopPromise = new Promise<void>((resolve) => {
          let settled = false
          const finishWait = () => {
            if (settled) return
            settled = true
            stopCompletedSync = true
            if (recorderStopTimeoutRef.current !== null) {
              window.clearTimeout(recorderStopTimeoutRef.current)
              recorderStopTimeoutRef.current = null
            }
            if (recorderStopResolverRef.current === finishWait) {
              recorderStopResolverRef.current = null
            }
            resolve()
          }
          recorderStopResolverRef.current = finishWait
          recorderStopTimeoutRef.current = window.setTimeout(finishWait, 1500)
        })
      }

      teardownMediaAndTimers({ discardRecordedChunks: false })
      drawFlatBaseline()

      const initialBytes = recordedBytesRef.current
      setSecondsLeft(Math.max(0, SESSION_DURATION_SECONDS - elapsedSeconds))
      setTranscriptDraft('')
      setSessionSnapshot({
        topic: lockedTopic,
        durationSeconds: elapsedSeconds,
        micActiveDuringSession: micWasActive,
        mediaRecorderUsed: recorderUsed,
        recordedAudioBytes: initialBytes,
        pauseCount: pauseSnapshot.pauseCount,
        totalFrames: pauseSnapshot.totalFrames,
        audibleFrames: pauseSnapshot.audibleFrames,
        autoTranscript: '',
      })
      setPhase('completed')

      if (!recorderUsed) {
        setTranscriptionStatus('unavailable')
        setTranscriptionNotice(
          'Browser audio recording (MediaRecorder) was unavailable for this session. Enter your spoken transcript manually below.',
        )
        return
      }

      setTranscriptionStatus('transcribing')
      setTranscriptionNotice('')

      if (stopPromise && !stopCompletedSync) {
        await stopPromise
      }

      if (!isMountedRef.current || sessionRunIdRef.current !== runId) {
        return
      }

      const chunks = recordedChunksRef.current
      const blobType =
        recorderMimeTypeRef.current || chunks[0]?.type || 'audio/webm'
      const audioBlob = new Blob(chunks, { type: blobType })
      recordedAudioBlobRef.current = audioBlob
      recordedBytesRef.current = Math.max(recordedBytesRef.current, audioBlob.size)

      setSessionSnapshot((prev) =>
        prev
          ? {
              ...prev,
              recordedAudioBytes: Math.max(prev.recordedAudioBytes, audioBlob.size),
            }
          : prev,
      )

      if (audioBlob.size === 0) {
        setTranscriptionStatus('failed')
        setTranscriptionNotice(
          'No audio data was captured from the microphone recorder. Check your microphone input or enter your spoken transcript manually below.',
        )
        return
      }

      await uploadAndTranscribeBlob(audioBlob, runId)
    },
    [drawFlatBaseline, teardownMediaAndTimers, uploadAndTranscribeBlob],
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
      const isAudible = rms > 0.015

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

  const handleStartChallenge = async () => {
    if (isRecordingRef.current || startingRef.current) return
    startingRef.current = true
    const runId = ++sessionRunIdRef.current

    transcriptionAbortRef.current?.abort()
    transcriptionAbortRef.current = null
    clearPendingRecorderStop()
    teardownMediaAndTimers({ discardRecordedChunks: true })
    aiAbortRef.current?.abort()
    aiAbortRef.current = null
    aiInFlightRef.current = false
    setAiLoading(false)
    setAiReview(null)
    setAiError(null)
    setSessionSnapshot(null)
    setRecorderState('idle')

    // Lock the exact currently displayed topic for the entire session (never regenerate on Start).
    const sessionTopic = topicRef.current
    activeSessionTopicRef.current = sessionTopic

    mediaRecorderUsedRef.current = false
    micActiveSessionRef.current = false
    recorderMimeTypeRef.current = 'audio/webm'
    setTranscriptDraft('')
    setTranscriptionStatus('idle')
    setTranscriptionNotice('')
    setTranscriptionModelUsed(null)
    setMicNotice('')
    pauseStatsRef.current = {
      totalFrames: 0,
      audibleFrames: 0,
      hasSpokenOnce: false,
      silenceStartedAt: null,
      pauseCount: 0,
    }

    // Require real microphone support and permission before starting recording or timer.
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicState('unsupported')
      const insecureContext =
        typeof window !== 'undefined' && window.isSecureContext === false
      setMicNotice(
        insecureContext
          ? 'Microphone access requires HTTPS or localhost. Open this site over HTTPS or localhost and click Start again.'
          : 'This browser does not support navigator.mediaDevices.getUserMedia. Use a modern browser with microphone access to record.',
      )
      startingRef.current = false
      return
    }

    let stream: MediaStream
    setMicState('requesting')
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (err) {
      if (!isMountedRef.current || sessionRunIdRef.current !== runId) {
        startingRef.current = false
        return
      }
      const name = err instanceof DOMException ? err.name : ''
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicState('denied')
        setMicNotice(
          'Microphone permission was denied. Allow microphone access in your browser settings and click Start again to record.',
        )
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setMicState('error')
        setMicNotice(
          'No microphone device was found. Connect a microphone and click Start again to record.',
        )
      } else {
        setMicState('error')
        setMicNotice(
          'Unable to access microphone (it may be in use by another app). Check your microphone and click Start again.',
        )
      }
      startingRef.current = false
      return
    }

    if (!isMountedRef.current || sessionRunIdRef.current !== runId) {
      stream.getTracks().forEach((track) => track.stop())
      startingRef.current = false
      return
    }

    const availableTracks =
      typeof stream.getAudioTracks === 'function'
        ? stream.getAudioTracks()
        : stream.getTracks()
    if (
      availableTracks.length === 0 ||
      availableTracks.every((track) => track.readyState === 'ended')
    ) {
      stream.getTracks().forEach((track) => track.stop())
      setMicState('error')
      setMicNotice(
        'No active microphone audio track was returned by the browser. Check your audio input device and try again.',
      )
      startingRef.current = false
      return
    }

    // Initialize real Web Audio analyser and MediaRecorder before starting the 30s countdown.
    let audioCtx: AudioContext
    let source: MediaStreamAudioSourceNode
    let analyser: AnalyserNode
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext
      audioCtx = new AudioCtx()
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        await audioCtx.resume().catch(() => {})
      }
      source = audioCtx.createMediaStreamSource(stream)
      analyser = audioCtx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
    } catch {
      stream.getTracks().forEach((track) => track.stop())
      setMicState('error')
      setMicNotice(
        'Unable to initialize live microphone audio processing in this browser.',
      )
      startingRef.current = false
      return
    }

    if (!isMountedRef.current || sessionRunIdRef.current !== runId) {
      source.disconnect()
      analyser.disconnect()
      void audioCtx.close().catch(() => {})
      stream.getTracks().forEach((track) => track.stop())
      startingRef.current = false
      return
    }

    let recorder: MediaRecorder | null = null
    if (typeof MediaRecorder === 'function') {
      try {
        const preferredMime = pickRecorderMimeType()
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime })
          : new MediaRecorder(stream)
        recorderMimeTypeRef.current =
          recorder.mimeType || preferredMime || 'audio/webm'

        recorder.ondataavailable = (event: BlobEvent) => {
          if (event.data && event.data.size > 0) {
            recordedChunksRef.current.push(event.data)
            recordedBytesRef.current += event.data.size
          }
        }
        recorder.onerror = () => {
          if (!isRecordingRef.current) return
          setRecorderState('error')
          setMicNotice(
            'Microphone audio recorder encountered an error during capture.',
          )
        }
        recorder.onstop = () => {
          const finalBytes = recordedBytesRef.current
          recorder!.ondataavailable = null
          recorder!.onerror = null
          recorder!.onstop = null
          setSessionSnapshot((prev) =>
            prev
              ? {
                  ...prev,
                  recordedAudioBytes: Math.max(prev.recordedAudioBytes, finalBytes),
                }
              : prev,
          )
          if (isMountedRef.current) {
            setRecorderState('stopped')
          }
          clearPendingRecorderStop()
        }
        recorder.start(250)
        if (recorder.state !== 'recording') {
          throw new Error('MediaRecorder failed to enter recording state')
        }
        mediaRecorderRef.current = recorder
        mediaRecorderUsedRef.current = true
        setRecorderState('recording')
      } catch {
        if (recorder) {
          recorder.ondataavailable = null
          recorder.onerror = null
          recorder.onstop = null
          try {
            if (recorder.state !== 'inactive') recorder.stop()
          } catch {
            // Ignore stop error on failed recorder.
          }
        }
        mediaRecorderRef.current = null
        mediaRecorderUsedRef.current = false
        source.disconnect()
        analyser.disconnect()
        void audioCtx.close().catch(() => {})
        stream.getTracks().forEach((track) => track.stop())
        setRecorderState('error')
        setMicState('error')
        setMicNotice(
          'Unable to start microphone audio recording in this browser. Check your microphone permissions and try again.',
        )
        startingRef.current = false
        return
      }
    }

    streamRef.current = stream
    audioCtxRef.current = audioCtx
    mediaSourceRef.current = source
    analyserRef.current = analyser
    micActiveSessionRef.current = true

    stream.getTracks().forEach((track) => {
      track.onended = () => {
        if (!isRecordingRef.current) return
        micActiveSessionRef.current = false
        stopMediaRecorderInstance(false)
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current)
          rafIdRef.current = null
        }
        setMicState('interrupted')
        setMicNotice('Microphone input was interrupted or disconnected mid-session.')
        setHasLiveSignal(false)
        drawFlatBaseline()
      }
    })

    startingRef.current = false
    setMicState('granted')
    isRecordingRef.current = true
    startTimestampRef.current = Date.now()
    setSecondsLeft(SESSION_DURATION_SECONDS)
    setPhase('recording')
    setHasLiveSignal(true)
    startVisualizerLoop()

    if (timerIdRef.current !== null) {
      window.clearInterval(timerIdRef.current)
    }
    timerIdRef.current = window.setInterval(() => {
      if (!isRecordingRef.current) return
      const elapsed = Math.floor((Date.now() - startTimestampRef.current) / 1000)
      const remaining = Math.max(0, SESSION_DURATION_SECONDS - elapsed)
      setSecondsLeft(remaining)
      if (remaining <= 0) {
        void finishSession(SESSION_DURATION_SECONDS)
      }
    }, 250)
  }

  const handleRetryTranscription = useCallback(() => {
    const blob = recordedAudioBlobRef.current
    if (
      phase !== 'completed' ||
      transcriptionStatus === 'transcribing' ||
      !blob ||
      blob.size === 0
    ) {
      return
    }
    void uploadAndTranscribeBlob(blob, sessionRunIdRef.current)
  }, [phase, transcriptionStatus, uploadAndTranscribeBlob])

  const handleReset = (options?: { newTopic?: boolean }) => {
    sessionRunIdRef.current += 1
    startingRef.current = false
    transcriptionAbortRef.current?.abort()
    transcriptionAbortRef.current = null
    aiAbortRef.current?.abort()
    aiAbortRef.current = null
    aiInFlightRef.current = false
    setAiLoading(false)
    clearPendingRecorderStop()
    teardownMediaAndTimers({ discardRecordedChunks: true })
    drawFlatBaseline()
    if (options?.newTopic) {
      const next = pickRandomTopic(topicRef.current)
      topicRef.current = next
      activeSessionTopicRef.current = next
      setTopic(next)
    }
    mediaRecorderUsedRef.current = false
    micActiveSessionRef.current = false
    recorderMimeTypeRef.current = 'audio/webm'
    setTranscriptDraft('')
    setSessionSnapshot(null)
    setAiReview(null)
    setAiError(null)
    setTranscriptionStatus('idle')
    setTranscriptionNotice('')
    setTranscriptionModelUsed(null)
    setMicNotice('')
    setRecorderState('idle')
    setSecondsLeft(SESSION_DURATION_SECONDS)
    setPhase('idle')
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaDevices?.getUserMedia === 'function'
    ) {
      setMicState('idle')
    }
  }

  const completedMetrics: CalculatedMetrics | null = useMemo(() => {
    if (!sessionSnapshot) return null
    const trimmedDraft = transcriptDraft.trim()
    return computeSpeakerMetrics({
      topic: sessionSnapshot.topic,
      transcript: trimmedDraft,
      durationSeconds: sessionSnapshot.durationSeconds,
      transcriptionStatus,
      micActiveDuringSession: sessionSnapshot.micActiveDuringSession,
      pauseCount: sessionSnapshot.pauseCount,
      totalFrames: sessionSnapshot.totalFrames,
      audibleFrames: sessionSnapshot.audibleFrames,
      manualTranscript:
        trimmedDraft.length > 0 && trimmedDraft !== sessionSnapshot.autoTranscript,
    })
  }, [sessionSnapshot, transcriptDraft, transcriptionStatus])

  const trimmedTranscript = transcriptDraft.trim()
  const usableWordCount = useMemo(
    () => countAlphanumericWords(trimmedTranscript),
    [trimmedTranscript],
  )

  const isTranscribing =
    phase === 'completed' && transcriptionStatus === 'transcribing'

  const canRequestAiReview =
    phase === 'completed' &&
    completedMetrics !== null &&
    !isTranscribing &&
    usableWordCount >= 5

  const handleRequestAiReview = async () => {
    if (
      !canRequestAiReview ||
      !completedMetrics ||
      aiLoading ||
      aiInFlightRef.current
    ) {
      return
    }

    aiInFlightRef.current = true
    aiAbortRef.current?.abort()
    const controller = new AbortController()
    aiAbortRef.current = controller

    setAiLoading(true)
    setAiError(null)
    setAiReview(null)

    try {
      const review = await requestSpeakerBoothReview(
        {
          topic: sessionSnapshot?.topic ?? activeSessionTopicRef.current,
          transcript: trimmedTranscript,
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
      if (
        !isMountedRef.current ||
        controller.signal.aborted ||
        aiAbortRef.current !== controller
      ) {
        return
      }
      setAiReview(review)
    } catch (err) {
      if (
        !isMountedRef.current ||
        controller.signal.aborted ||
        aiAbortRef.current !== controller
      ) {
        return
      }
      setAiError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to fetch AI Speaking Coach feedback right now.',
      )
    } finally {
      if (isMountedRef.current && aiAbortRef.current === controller) {
        aiInFlightRef.current = false
        setAiLoading(false)
      }
    }
  }

  const micLabel = (() => {
    switch (micState) {
      case 'idle':
        return 'Microphone Ready'
      case 'requesting':
        return 'Requesting Mic Permission…'
      case 'granted':
        return phase === 'recording' ? 'REC: RECORDING LIVE' : 'Microphone Checked'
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

  const showManualFallbackBanner =
    phase === 'completed' &&
    (transcriptionStatus === 'failed' ||
      transcriptionStatus === 'no-speech' ||
      transcriptionStatus === 'unavailable')

  const canRetryAudioUpload =
    showManualFallbackBanner &&
    sessionSnapshot !== null &&
    sessionSnapshot.mediaRecorderUsed &&
    sessionSnapshot.recordedAudioBytes > 0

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
                <strong>Local Faster-Whisper Transcription:</strong> Records
                your actual microphone audio and transcribes it locally on the
                backend without browser speech-recognition network errors.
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
            Audio Handling: Microphone audio is captured in browser memory for
            your live waveform and sent to the InteractUp backend solely for
            local Faster-Whisper transcription after you stop—temporary files
            are deleted immediately after processing.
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
                {phase === 'completed'
                  ? isTranscribing
                    ? 'Transcribing Audio…'
                    : 'Session Complete'
                  : micLabel}
              </span>
            </div>

            <span className={`mic-state-pill mic-state-${micState}`}>
              {micState === 'granted' ||
              micState === 'idle' ||
              micState === 'requesting' ? (
                <Mic size={13} />
              ) : (
                <MicOff size={13} />
              )}
              {micState === 'idle'
                ? 'Permission asked on start'
                : micState === 'requesting'
                  ? 'Awaiting browser permission'
                  : micState === 'granted'
                    ? phase === 'completed'
                      ? 'Mic released'
                      : 'Mic active'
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
                  disabled={micState === 'requesting'}
                  onClick={() => {
                    const next = pickRandomTopic(topicRef.current)
                    topicRef.current = next
                    activeSessionTopicRef.current = next
                    setTopic(next)
                  }}
                >
                  <Shuffle size={13} /> New topic
                </button>
              )}
            </div>
            <p id="booth-topic-text" className="topic-text">
              {topic}
            </p>
            {phase === 'idle' && (
              <p className="topic-preview-note">
                Click &ldquo;Start 30s Challenge&rdquo; to speak on this exact topic, or choose &ldquo;New topic&rdquo; above before starting.
              </p>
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
                  : phase === 'completed'
                    ? 'Session complete — microphone released'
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
              <span
                key={idx}
                style={{ height: `${Math.max(12, Math.round(level * 0.34))}px` }}
              />
            ))}
          </div>

          {phase === 'recording' && (
            <div id="booth-live-stream-box" className="booth-live-stream-box">
              <div className="live-stream-header">
                <span className="live-stream-badge">
                  LOCAL AUDIO CAPTURE
                </span>
                <span className="live-stream-status">
                  {recorderState === 'recording'
                    ? 'Recording audio'
                    : recorderState === 'error'
                      ? 'Recorder error'
                      : 'Timer active'}
                </span>
              </div>
              <p id="booth-live-stream-text" aria-live="polite">
                <span className="transcript-placeholder">
                  Speak clearly on your topic. Your audio is being recorded
                  locally and will be transcribed via Faster-Whisper as soon as
                  you stop or the 30s timer finishes.
                </span>
              </p>
              {recorderState === 'recording' && (
                <span className="recorder-status-line">
                  Microphone audio stream &amp; MediaRecorder active
                </span>
              )}
            </div>
          )}

          {micNotice && (
            <div className="booth-notice" role="status">
              <AlertTriangle size={15} />
              <div className="booth-notice-content">
                <span>{micNotice}</span>
              </div>
            </div>
          )}

          <div className="console-footer">
            {phase === 'idle' && (
              <button
                id="btn-booth-action"
                type="button"
                className="primary-button booth-primary-btn"
                disabled={micState === 'requesting'}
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
                onClick={() => void finishSession()}
              >
                <Square size={15} /> Stop &amp; View Metrics
              </button>
            )}

            {phase === 'completed' && (
              <button
                id="btn-booth-reset"
                type="button"
                className="primary-button booth-primary-btn"
                onClick={() => handleReset({ newTopic: false })}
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
                Topic: <strong>{sessionSnapshot?.topic ?? topic}</strong>
              </p>
              <div className="scorecard-status-row">
                <span className="status-chip">
                  Mic:{' '}
                  {sessionSnapshot?.micActiveDuringSession
                    ? sessionSnapshot.mediaRecorderUsed &&
                      sessionSnapshot.recordedAudioBytes > 0
                      ? `Captured (${Math.max(1, Math.round(sessionSnapshot.recordedAudioBytes / 1024))} KB) · Released`
                      : 'Stream recorded · Released'
                    : 'Not captured'}
                </span>
                <span className="status-chip">
                  Transcription:{' '}
                  {transcriptionStatus === 'transcribing'
                    ? 'Transcribing audio…'
                    : transcriptionStatus === 'completed'
                      ? `Complete (${transcriptionModelUsed ?? 'Faster-Whisper'})`
                      : transcriptionStatus === 'no-speech'
                        ? 'No speech detected (manual ready)'
                        : transcriptionStatus === 'failed'
                          ? 'Failed (manual ready)'
                          : transcriptionStatus === 'unavailable'
                            ? 'Unavailable (manual ready)'
                            : 'Pending'}
                </span>
                <span className="status-chip">
                  AI Review:{' '}
                  {aiLoading
                    ? 'Analyzing'
                    : aiError
                      ? 'Unavailable'
                      : aiReview
                        ? 'Ready'
                        : 'Optional'}
                </span>
              </div>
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
                onClick={() => handleReset({ newTopic: true })}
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
                {isTranscribing
                  ? 'Transcribing'
                  : completedMetrics.transcriptCompleteness}
              </strong>
              <span>Transcript completeness</span>
            </div>
          </div>

          <div className="booth-local-feedback">
            <strong>{completedMetrics.localSummaryTitle}</strong>
            <p>{completedMetrics.localSummaryDetail}</p>
            <small>
              Note: Measured metrics and pace estimates are automated
              calculations for self-practice—not certified speaking or
              pronunciation assessments.
            </small>
          </div>

          <div id="score-transcript-card" className="transcript-card">
            <label
              htmlFor="score-transcript-input"
              className="transcript-card-label"
            >
              {isTranscribing
                ? 'TRANSCRIPT (TRANSCRIBING AUDIO…)'
                : showManualFallbackBanner
                  ? 'TRANSCRIPT (MANUAL ENTRY / CORRECTION FALLBACK)'
                  : 'CAPTURED TRANSCRIPT (EDITABLE)'}
            </label>

            {isTranscribing && (
              <p className="transcript-transcribing-note" role="status">
                <Loader2 size={14} className="spin" />
                <span>
                  Uploading recorded audio and transcribing locally with
                  Faster-Whisper…
                </span>
              </p>
            )}

            {showManualFallbackBanner && (
              <div className="transcript-fallback-box" role="status">
                <p className="transcript-fallback-note">
                  {transcriptionNotice ||
                    'Automatic audio transcription did not produce a transcript. Your recorded session and duration were preserved—type or paste what you spoke below to continue to AI analysis.'}
                </p>
                {canRetryAudioUpload && (
                  <button
                    type="button"
                    className="booth-notice-action"
                    onClick={handleRetryTranscription}
                  >
                    <RotateCcw size={13} /> Retry transcription
                  </button>
                )}
              </div>
            )}

            <textarea
              id="score-transcript-input"
              className="transcript-textarea"
              rows={4}
              maxLength={6000}
              disabled={isTranscribing}
              aria-label="Spoken transcript"
              placeholder={
                isTranscribing
                  ? 'Transcribing your recorded microphone audio…'
                  : showManualFallbackBanner
                    ? 'Type or paste what you spoke during your 30-second attempt (at least 5 words) to get AI feedback…'
                    : 'Your transcribed speech appears here. You can review or correct any words before requesting AI coaching.'
              }
              value={transcriptDraft}
              onChange={(event) => {
                setTranscriptDraft(event.target.value)
                if (aiError) setAiError(null)
              }}
            />
          </div>

          <div className="ai-coach-panel">
            <div className="ai-coach-header">
              <div>
                <span className="section-kicker">GEMINI AI SPEAKING COACH</span>
                <h4>Qualitative Speech Structure &amp; Clarity Review</h4>
                <p>
                  Analyzes your captured or manually entered transcript and
                  timing context—never guesses acoustic voice tone or
                  pronunciation.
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
                {isTranscribing
                  ? 'Waiting for local audio transcription to complete before generating an AI Speaking Coach review.'
                  : 'At least 5 spoken words are required before requesting a transcript-based AI Speaking Coach review. Enter or expand your transcript above, or try another speaking attempt.'}
              </p>
            )}

            {aiError && (
              <div className="booth-notice booth-notice-error" role="alert">
                <AlertTriangle size={16} />
                <div className="booth-notice-content">
                  <span>{aiError}</span>
                  {canRequestAiReview && !aiLoading && (
                    <button
                      type="button"
                      className="booth-notice-action"
                      onClick={() => void handleRequestAiReview()}
                    >
                      <RotateCcw size={13} /> Retry AI Review
                    </button>
                  )}
                </div>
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
                  {aiReview.metrics_context && (
                    <>
                      Context sent: {aiReview.metrics_context.word_count} words ·{' '}
                      {aiReview.metrics_context.duration_seconds}s
                      {aiReview.metrics_context.estimated_wpm !== null
                        ? ` · ~${aiReview.metrics_context.estimated_wpm} WPM`
                        : ''}{' '}
                      —{' '}
                    </>
                  )}
                  {aiReview.disclaimer}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
