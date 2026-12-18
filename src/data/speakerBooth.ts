export const SESSION_DURATION_SECONDS = 30

// Verified original 30-Second Speaker Booth topics from interactup.in
export const SPEAKER_BOOTH_TOPICS = [
  'Why pineapple on pizza is a masterclass in corporate casing strategy',
  'How to explain LinkedIn personal branding to your traditional grandmother',
  'Should standard university degrees be replaced by startup casing chapter matches?',
  'Why making friends at a wellness lounge beats transactional professional networking',
  'How impromptu public speaking conquered my stage fear in less than 3 days',
  'The operations strategy behind running a viral virtual Gen-Z community hub',
  'Why soft skills and emotional wellness are the ultimate modern hard skills',
  'If you had to launch a startup with the peer sitting next to you, what would you co-create?',
  'Why students across every branch should dump transactional card-swapping for authentic wellness chapter circles',
  'How modern theatre and script-reading help builders overcome speaking anxiety',
] as const

const FILLER_REGEX =
  /\b(um|uh|uhm|er|like|you know|actually|basically|literally|sort of|kind of|i mean)\b/gi

const STOP_WORDS = new Set([
  'the',
  'is',
  'are',
  'was',
  'were',
  'a',
  'an',
  'and',
  'or',
  'to',
  'of',
  'in',
  'on',
  'for',
  'with',
  'by',
  'that',
  'this',
  'it',
  'how',
  'why',
  'should',
  'if',
  'you',
  'your',
  'be',
  'can',
  'from',
  'into',
  'had',
  'what',
  'would',
])

export type TranscriptCompleteness =
  | 'complete'
  | 'partial'
  | 'empty'
  | 'unavailable'

export type TranscriptionPhaseStatus =
  | 'idle'
  | 'transcribing'
  | 'completed'
  | 'no-speech'
  | 'failed'
  | 'unavailable'

export interface CalculatedMetrics {
  durationSeconds: number
  wordCount: number | null
  estimatedWpm: number | null
  fillerCount: number
  fillerBreakdown: { word: string; count: number }[]
  pauseCount: number | null
  audibleVoicePercent: number | null
  transcriptCompleteness: TranscriptCompleteness
  localSummaryTitle: string
  localSummaryDetail: string
  topicOverlapCount: number
}

export function pickRandomTopic(exclude?: string): string {
  const pool = exclude
    ? SPEAKER_BOOTH_TOPICS.filter((t) => t !== exclude)
    : [...SPEAKER_BOOTH_TOPICS]
  const index = Math.floor(Math.random() * pool.length)
  return pool[index] ?? SPEAKER_BOOTH_TOPICS[0]
}

export function computeSpeakerMetrics(params: {
  topic: string
  transcript: string
  durationSeconds: number
  transcriptionStatus: TranscriptionPhaseStatus
  micActiveDuringSession: boolean
  pauseCount: number
  totalFrames: number
  audibleFrames: number
  manualTranscript?: boolean
}): CalculatedMetrics {
  const combined = params.transcript.trim()
  const words = combined ? combined.split(/\s+/).filter(Boolean) : []
  const hasUsableWords = words.length > 0
  const isTranscribing = params.transcriptionStatus === 'transcribing'
  const autoUnavailable =
    isTranscribing ||
    params.transcriptionStatus === 'failed' ||
    params.transcriptionStatus === 'unavailable'
  const wordCount = !autoUnavailable || hasUsableWords ? words.length : null
  const safeDuration = Math.max(1, params.durationSeconds)
  const effectiveDivisor = Math.max(2, safeDuration)

  const estimatedWpm =
    wordCount !== null && wordCount > 0
      ? Math.round((wordCount / effectiveDivisor) * 60)
      : wordCount === 0
        ? 0
        : null

  const fillerCounts = new Map<string, number>()
  let fillerCount = 0
  if (combined) {
    const matches = combined.match(FILLER_REGEX) ?? []
    fillerCount = matches.length
    for (const raw of matches) {
      const normalized = raw.toLowerCase()
      fillerCounts.set(normalized, (fillerCounts.get(normalized) ?? 0) + 1)
    }
  }
  const fillerBreakdown = Array.from(fillerCounts.entries())
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count)

  const audibleVoicePercent =
    params.micActiveDuringSession && params.totalFrames > 0
      ? Math.round((params.audibleFrames / params.totalFrames) * 100)
      : null

  const pauseCount = params.micActiveDuringSession ? params.pauseCount : null

  let transcriptCompleteness: TranscriptCompleteness
  if (autoUnavailable && !hasUsableWords) {
    transcriptCompleteness = 'unavailable'
  } else if (!hasUsableWords) {
    transcriptCompleteness = 'empty'
  } else if (params.manualTranscript || params.transcriptionStatus !== 'completed') {
    transcriptCompleteness = 'partial'
  } else {
    transcriptCompleteness = 'complete'
  }

  const topicKeywords = params.topic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w))
  const lowerCombined = combined.toLowerCase()
  const topicOverlapCount = topicKeywords.filter((kw) =>
    lowerCombined.includes(kw),
  ).length

  let localSummaryTitle: string
  let localSummaryDetail: string

  if (isTranscribing && !hasUsableWords) {
    localSummaryTitle = 'Transcribing recorded audio…'
    localSummaryDetail = `Your microphone remained active for ${safeDuration}s (${audibleVoicePercent ?? 0}% active audio energy, ${pauseCount ?? 0} pause(s) >= 0.8s). Local Faster-Whisper transcription is processing your recording.`
  } else if (autoUnavailable && !hasUsableWords) {
    localSummaryTitle = 'Timed audio practice completed (transcription unavailable)'
    if (params.micActiveDuringSession) {
      localSummaryDetail = `Your microphone remained active for ${safeDuration}s (${audibleVoicePercent ?? 0}% active audio energy, ${pauseCount ?? 0} pause(s) >= 0.8s). Automatic audio transcription could not complete, so enter or paste your spoken transcript below to run AI coaching feedback.`
    } else {
      localSummaryDetail =
        'You completed a timed practice session. Audio capture was unavailable; you can still enter a transcript below for AI review.'
    }
  } else if ((wordCount ?? 0) === 0) {
    localSummaryTitle = 'No speech detected'
    localSummaryDetail =
      'No words were detected in the recorded audio. Ensure your microphone is unmuted, or enter your spoken transcript below to continue to AI review.'
  } else if ((wordCount ?? 0) < 5) {
    localSummaryTitle = `Very brief attempt (${wordCount} word${wordCount === 1 ? '' : 's'})`
    localSummaryDetail =
      'Speak continuously for 25–40+ words during the 30-second window (or add more of your spoken transcript below) so pacing, filler habits, and AI structure feedback have enough material.'
  } else {
    const wpm = estimatedWpm ?? 0
    if (wpm > 165) {
      localSummaryTitle = `Fast-paced delivery (~${wpm} WPM)`
      localSummaryDetail = `Captured ${wordCount} words in ${safeDuration}s. Slowing slightly toward 120–150 WPM can help key points land clearly.`
    } else if (wpm < 95) {
      localSummaryTitle = `Measured, deliberate pace (~${wpm} WPM)`
      localSummaryDetail = `Captured ${wordCount} words in ${safeDuration}s. Try connecting ideas with fewer long pauses to build conversational momentum.`
    } else {
      localSummaryTitle = `Conversational pace (~${wpm} WPM)`
      localSummaryDetail = `Captured ${wordCount} words in ${safeDuration}s with ${fillerCount} detected filler phrase(s).`
    }
    if (params.manualTranscript) {
      localSummaryDetail += ' Metrics updated from your manually entered/edited transcript.'
    }
    if (topicOverlapCount === 0 && (wordCount ?? 0) >= 8) {
      localSummaryDetail +=
        ' Note: few keywords from the prompt appeared verbatim; double-check that your answer stayed anchored to the topic.'
    }
  }

  return {
    durationSeconds: safeDuration,
    wordCount,
    estimatedWpm,
    fillerCount,
    fillerBreakdown,
    pauseCount,
    audibleVoicePercent,
    transcriptCompleteness,
    localSummaryTitle,
    localSummaryDetail,
    topicOverlapCount,
  }
}
