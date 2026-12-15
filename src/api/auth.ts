import { ApiClientError, apiRequest } from './client'

export type StaffRole = 'admin' | 'coordinator'
export type AuthPortal = 'admin' | 'team'

export interface StaffUser {
  public_id: string
  email: string
  full_name: string
  role: StaffRole
  is_active: boolean
  last_login_at_utc: string | null
  permissions: string[]
}

export interface AuthTokenResponse {
  access_token: string
  refresh_token: string | null
  token_type: string
  expires_in_seconds: number
  csrf_token: string | null
  user: StaffUser
}

const CSRF_COOKIE_NAME = 'interactup_csrf_token'

// Short-lived access token and CSRF token reside ONLY in JS memory (never localStorage).
let inMemoryAccessToken: string | null = null
let inMemoryCsrfToken: string | null = null
let refreshInFlight: Promise<AuthTokenResponse> | null = null
let sessionExpiredHandler: (() => void) | null = null

export function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null
  const prefix = `${CSRF_COOKIE_NAME}=`
  const parts = document.cookie.split(';')
  for (const part of parts) {
    const trimmed = part.trim()
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length))
    }
  }
  return null
}

export function hasSessionCookieHint(): boolean {
  return Boolean(inMemoryCsrfToken || readCsrfCookie())
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken
}

export function setInMemoryAuth(token: string | null, csrf?: string | null): void {
  inMemoryAccessToken = token
  if (csrf !== undefined) {
    inMemoryCsrfToken = csrf
  }
}

export function clearInMemoryAuth(): void {
  inMemoryAccessToken = null
  inMemoryCsrfToken = null
}

export function registerSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler
}

function resolveCsrfHeader(): Record<string, string> {
  const token = readCsrfCookie() || inMemoryCsrfToken
  return token ? { 'X-CSRF-Token': token } : {}
}

export async function loginStaff(payload: {
  email: string
  password: string
  portal: AuthPortal
}): Promise<AuthTokenResponse> {
  const result = await apiRequest<AuthTokenResponse>('/api/v1/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'X-Auth-Transport': 'cookie',
    },
    body: payload,
  })
  setInMemoryAuth(result.access_token, result.csrf_token)
  return result
}

export async function refreshStaffSession(): Promise<AuthTokenResponse> {
  if (refreshInFlight) {
    return refreshInFlight
  }

  refreshInFlight = (async () => {
    const result = await apiRequest<AuthTokenResponse>('/api/v1/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Auth-Transport': 'cookie',
        ...resolveCsrfHeader(),
      },
    })
    setInMemoryAuth(result.access_token, result.csrf_token)
    return result
  })().finally(() => {
    refreshInFlight = null
  })

  return refreshInFlight
}

export async function logoutStaffSession(): Promise<void> {
  try {
    await apiRequest<void>('/api/v1/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'X-Auth-Transport': 'cookie',
        ...resolveCsrfHeader(),
      },
    })
  } finally {
    clearInMemoryAuth()
  }
}

export async function fetchCurrentStaffUser(): Promise<StaffUser> {
  return authenticatedRequest<StaffUser>('/api/v1/auth/me', { method: 'GET' })
}

export async function authenticatedRequest<TResponse>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
    body?: unknown
    signal?: AbortSignal
    timeoutMs?: number
  } = {},
): Promise<TResponse> {
  const execute = (token: string | null) =>
    apiRequest<TResponse>(path, {
      ...options,
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })

  try {
    return await execute(inMemoryAccessToken)
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 401) {
      try {
        const refreshed = await refreshStaffSession()
        return await execute(refreshed.access_token)
      } catch {
        clearInMemoryAuth()
        sessionExpiredHandler?.()
        throw new ApiClientError({
          message: 'Your session has expired. Please sign in again.',
          status: 401,
          code: 'SESSION_EXPIRED',
        })
      }
    }
    throw err
  }
}
