import type { ApiErrorBody, ApiFieldError } from './types'

const DEFAULT_TIMEOUT_MS = 60000

export class ApiClientError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly fieldErrors: Record<string, string>
  readonly retryAfterSeconds?: number
  readonly isNetworkError: boolean

  constructor(options: {
    message: string
    status: number
    code: string
    requestId?: string
    fieldErrors?: Record<string, string>
    retryAfterSeconds?: number
    isNetworkError?: boolean
  }) {
    super(options.message)
    this.name = 'ApiClientError'
    this.status = options.status
    this.code = options.code
    this.requestId = options.requestId
    this.fieldErrors = options.fieldErrors ?? {}
    this.retryAfterSeconds = options.retryAfterSeconds
    this.isNetworkError = options.isNetworkError ?? false
  }
}

export function getApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? ''
  return raw.trim().replace(/\/+$/, '')
}

function mapFieldErrors(details?: ApiFieldError[]): Record<string, string> {
  if (!Array.isArray(details)) return {}
  const mapped: Record<string, string> = {}
  for (const item of details) {
    if (item.field && item.message && !mapped[item.field]) {
      mapped[item.field] = item.message
    }
  }
  return mapped
}

export async function apiRequest<TResponse>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
    body?: unknown
    headers?: Record<string, string>
    credentials?: RequestCredentials
    signal?: AbortSignal
    timeoutMs?: number
  } = {},
): Promise<TResponse> {
  const baseUrl = getApiBaseUrl()
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${baseUrl}${normalizedPath}`

  const timeoutController = new AbortController()
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const timeoutId = window.setTimeout(() => timeoutController.abort(), timeoutMs)

  const handleExternalAbort = () => timeoutController.abort()
  options.signal?.addEventListener('abort', handleExternalAbort, { once: true })

  try {
    const response = await fetch(url, {
      method: options.method ?? 'GET',
      credentials: options.credentials,
      headers: {
        Accept: 'application/json',
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers ?? {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: timeoutController.signal,
    })

    const retryHeader = response.headers.get('Retry-After')
    const retryAfterSeconds = retryHeader ? Number.parseInt(retryHeader, 10) : undefined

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
          `Request failed with status ${response.status}. Please try again.`,
        status: response.status,
        code: apiError?.code || 'HTTP_ERROR',
        requestId: apiError?.request_id,
        fieldErrors: mapFieldErrors(apiError?.details),
        retryAfterSeconds: Number.isFinite(retryAfterSeconds)
          ? retryAfterSeconds
          : undefined,
      })
    }

    return parsed as TResponse
  } catch (err) {
    if (err instanceof ApiClientError) {
      throw err
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError({
        message: 'The request timed out or was cancelled. Please check your connection and try again.',
        status: 0,
        code: 'REQUEST_TIMEOUT',
        isNetworkError: true,
      })
    }
    throw new ApiClientError({
      message: 'Unable to reach the InteractUp server. Please check your network connection and retry.',
      status: 0,
      code: 'NETWORK_ERROR',
      isNetworkError: true,
    })
  } finally {
    window.clearTimeout(timeoutId)
    options.signal?.removeEventListener('abort', handleExternalAbort)
  }
}
