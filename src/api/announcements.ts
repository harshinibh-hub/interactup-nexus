import { authenticatedRequest } from './auth'
import { ApiClientError, apiRequest } from './client'

// Endpoints the backend still needs:
//   GET    /api/v1/announcements            -> { announcements: Announcement[] }
//   POST   /api/v1/admin/announcements      <- { title, body }
//   DELETE /api/v1/admin/announcements/{id}
export interface Announcement {
  id: string
  title: string
  body: string
  published_at_utc: string
}

export async function fetchAnnouncements(): Promise<{
  available: boolean
  announcements: Announcement[]
}> {
  try {
    const data = await apiRequest<{ announcements?: Announcement[] }>('/api/v1/announcements')
    const list = data?.announcements ?? []
    const newestFirst = [...list].sort((a, b) =>
      b.published_at_utc.localeCompare(a.published_at_utc),
    )
    return { available: true, announcements: newestFirst }
  } catch (err) {
    // 404: the backend has no announcements feature yet, so nothing is published.
    if (err instanceof ApiClientError && err.status === 404) {
      return { available: false, announcements: [] }
    }
    throw err
  }
}

export function createAnnouncement(payload: { title: string; body: string }): Promise<Announcement> {
  return authenticatedRequest<Announcement>('/api/v1/admin/announcements', {
    method: 'POST',
    body: payload,
  })
}

export function deleteAnnouncement(id: string): Promise<void> {
  return authenticatedRequest<void>(`/api/v1/admin/announcements/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}
