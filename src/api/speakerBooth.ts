import { ApiClientError, getApiBaseUrl } from './client'
import type { ApiErrorBody } from './types'

const TRANSCRIPTION_TIMEOUT_MS = 90000

export interface SpeakerBoothTranscribeResponsePayload {
  transcript: string
  status: 'completed' | 'no_speech'
  language: string | null
  duration_seconds: number | null
  model: string
  word_count: number
  message: string | null
}

function mimeTypeToExtension(mimeType: string): string {
  const lower = mimeType.toLowerCase()
  if (lower.includes('ogg')) return 'ogg'
  if (lower.includes('mp4') || lower.includes('m4a')) return 'mp4'
  if (lower.includes('wav')) return 'wav'
  if (lower.includes('mpeg') || lower.includes('mp3')) return 'mp3'
  if (lower.includes('flac')) return 'flac'
  return 'webm'
}

export async function transcribeSpeakerBoothAudio(
  audioBlob: Blob,
  signal?: AbortSignal,
): Promise<SpeakerBoothTranscribeResponsePayload> {
  const baseUrl = getApiBaseUrl()
  const url = `${baseUrl}/api/v1/speaker-booth/transcribe`

  const formData = new FormData()
  const ext = mimeTypeToExtension(audioBlob.type || 'audio/webm')
  formData.append('audio', audioBlob, `speaker-booth-recording.${ext}`)

  const timeoutController = new AbortController()
  const timeoutId = window.setTimeout(
    () => timeoutController.abort(),
    TRANSCRIPTION_TIMEOUT_MS,
  )
  const handleExternalAbort = () => timeoutController.abort()
  signal?.addEventListener('abort', handleExternalAbort, { once: true })

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
      },
      body: formData,
      signal: timeoutController.signal,
    })

    const contentType = response.headers.get('Content-Type') ?? ''
    let parsed: unknown = null
    if (contentType.includes('application/json')) {
      parsed = await response.json().catch(() => null)
    }

    if (!response.ok) {
      const errorBody = (parsed ?? {}) as ApiErrorBody
      const apiError = errorBody.error
      throw new ApiClientError({
        message:
          apiError?.message ||
          `Audio transcription failed with status ${response.status}. You can retry or enter your transcript manually.`,
        status: response.status,
        code: apiError?.code || 'TRANSCRIPTION_ERROR',
        requestId: apiError?.request_id,
      })
    }

    const payload = parsed as SpeakerBoothTranscribeResponsePayload | null
    if (
      !payload ||
      typeof payload.transcript !== 'string' ||
      (payload.status !== 'completed' && payload.status !== 'no_speech')
    ) {
      throw new ApiClientError({
        message:
          'Received an invalid transcription response from the server. You can retry or enter your transcript manually.',
        status: response.status,
        code: 'INVALID_TRANSCRIPTION_RESPONSE',
      })
    }

    return payload
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError({
        message:
          'Audio transcription request timed out or was cancelled. You can retry or enter your transcript manually.',
        status: 0,
        code: 'REQUEST_TIMEOUT',
        isNetworkError: true,
      })
    }
    throw new ApiClientError({
      message:
        'Unable to reach the backend transcription service. Ensure the backend server is running and retry, or enter your transcript manually.',
      status: 0,
      code: 'NETWORK_ERROR',
      isNetworkError: true,
    })
  } finally {
    window.clearTimeout(timeoutId)
    signal?.removeEventListener('abort', handleExternalAbort)
  }
}
