import { useCallback, useEffect, useState } from 'react'
import { fetchAnnouncements, type Announcement } from '../api/announcements'

export function useAnnouncements() {
  const [items, setItems] = useState<Announcement[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading')

  const load = useCallback(() => {
    fetchAnnouncements()
      .then((result) => {
        setItems(result.announcements)
        setStatus(result.available ? 'ready' : 'unavailable')
      })
      .catch(() => setStatus('error'))
  }, [])

  // Check again every minute so new posts appear without refreshing.
  useEffect(() => {
    load()
    const timer = window.setInterval(load, 60_000)
    return () => window.clearInterval(timer)
  }, [load])

  return { items, status, reload: load }
}
