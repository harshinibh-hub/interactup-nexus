import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchAnnouncements, type Announcement } from '../api/announcements'

export function useAnnouncements() {
  const [items, setItems] = useState<Announcement[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading')
  const mountedRef = useRef(true)
  const requestIdRef = useRef(0)

  const load = useCallback(() => {
    const requestId = ++requestIdRef.current
    fetchAnnouncements()
      .then((result) => {
        if (!mountedRef.current || requestId !== requestIdRef.current) return
        setItems(result.announcements)
        setStatus(result.available ? 'ready' : 'unavailable')
      })
      .catch(() => {
        if (!mountedRef.current || requestId !== requestIdRef.current) return
        setStatus('error')
      })
  }, [])

  // Check again every minute so new posts appear without refreshing.
  useEffect(() => {
    mountedRef.current = true
    load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      mountedRef.current = false
      window.clearInterval(timer)
    }
  }, [load])

  return { items, status, reload: load }
}
