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
  finalTranscript: string
  interimTranscript: string
  durationSeconds: number
  speechSupported: boolean
  micActiveDuringSession: boolean
  pauseCount: number
  totalFrames: number
  audibleFrames: number
}): CalculatedMetrics {
  const combined = `${params.finalTranscript} ${params.interimTranscript}`.trim()
  const words = combined ? combined.split(/\s+/).filter(Boolean) : []
  const wordCount = params.speechSupported ? words.length : null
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
  if (!params.speechSupported) {
    transcriptCompleteness = 'unavailable'
  } else if (!combined) {
    transcriptCompleteness = 'empty'
  } else if (params.interimTranscript.trim().length > 0) {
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

  if (!params.speechSupported) {
    localSummaryTitle = 'Timed audio practice completed (transcription unavailable)'
    localSummaryDetail = params.micActiveDuringSession
      ? `Your microphone remained active for ${safeDuration}s (${audibleVoicePercent ?? 0}% active audio energy, ${pauseCount ?? 0} pause(s) >= 0.8s). Live browser speech-to-text is unavailable in this browser, so word and AI transcript metrics could not be computed.`
      : `You completed a ${safeDuration}s timed practice session. Browser speech recognition and microphone capture were unavailable.`
  } else if ((wordCount ?? 0) === 0) {
    localSummaryTitle = 'No speech detected'
    localSummaryDetail =
      'No words were captured in the transcript. Ensure your microphone is unmuted, permission is granted, and speak clearly into your device.'
  } else if ((wordCount ?? 0) < 5) {
    localSummaryTitle = `Very brief attempt (${wordCount} word${wordCount === 1 ? '' : 's'})`
    localSummaryDetail =
      'Speak continuously for 25–40+ words during the 30-second window so pacing, filler habits, and AI structure feedback have enough material.'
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
