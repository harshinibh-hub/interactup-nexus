import { apiRequest } from './client'
import type { VerifiedDestination } from '../lib/pages'

const AI_TIMEOUT_MS = 28000

export interface UppyHistoryTurnPayload {
  role: 'user' | 'assistant'
  content: string
}

export interface UppyNavigationPayload {
  action: 'navigate'
  destination: VerifiedDestination['id']
  label: string
  href: string
}

export interface UppyChatResponsePayload {
  answer: string
  navigation: UppyNavigationPayload | null
  suggested_followups: string[]
  grounding_note: 'verified_website_info' | 'general_ai_response' | 'mixed'
}

export interface UppyStatusPayload {
  configured: boolean
  destinations: { id: string; label: string; href: string }[]
}

export interface SpeakerBoothMetricsPayload {
  word_count: number
  estimated_wpm: number | null
  filler_count: number
  filler_words: string[]
  pause_count: number | null
  transcript_completeness: 'complete' | 'partial' | 'empty' | 'unavailable'
}

export interface SpeakerBoothReviewRequestPayload {
  topic: string
  transcript: string
  duration_seconds: number
  metrics: SpeakerBoothMetricsPayload
}

export interface SpeakerBoothReviewResponsePayload {
  overall_feedback: string
  topic_relevance: string
  clarity: string
  structure: string
  reasoning: string
  vocabulary: string
  strengths: string[]
  improvements: string[]
  better_answer_suggestion: string
  next_practice: string
  metrics_context: {
    word_count: number
    duration_seconds: number
    estimated_wpm: number | null
  }
  disclaimer: string
}

export function fetchUppyStatus(signal?: AbortSignal): Promise<UppyStatusPayload> {
  return apiRequest<UppyStatusPayload>('/api/v1/assistant/status', {
    signal,
    timeoutMs: 8000,
  })
}

export function sendUppyChatMessage(
  payload: {
    message: string
    history: UppyHistoryTurnPayload[]
    current_page?: string
  },
  signal?: AbortSignal,
): Promise<UppyChatResponsePayload> {
  return apiRequest<UppyChatResponsePayload>('/api/v1/assistant/chat', {
    method: 'POST',
    body: payload,
    signal,
    timeoutMs: AI_TIMEOUT_MS,
  })
}

export function requestSpeakerBoothReview(
  payload: SpeakerBoothReviewRequestPayload,
  signal?: AbortSignal,
): Promise<SpeakerBoothReviewResponsePayload> {
  return apiRequest<SpeakerBoothReviewResponsePayload>('/api/v1/speaker-booth/review', {
    method: 'POST',
    body: payload,
    signal,
    timeoutMs: AI_TIMEOUT_MS,
  })
}
