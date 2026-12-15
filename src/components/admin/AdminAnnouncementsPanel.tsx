import { useState } from 'react'
import { createAnnouncement, deleteAnnouncement } from '../../api/announcements'
import { ApiClientError } from '../../api/client'
import { useAnnouncements } from '../../pages/useAnnouncements'

export default function AdminAnnouncementsPanel() {
  const { items, status, reload } = useAnnouncements()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
      reload()
      return true
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Something went wrong.')
      return false
    } finally {
      setBusy(false)
    }
  }

  const ready = status === 'ready'

  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 680 }}>
      {status === 'unavailable' && (
        <div className="portal-alert portal-alert-warn" role="status">
          Publishing is not available yet. The backend needs the announcements endpoints.
        </div>
      )}
      {status === 'error' && (
        <div className="portal-alert portal-alert-error" role="alert">
          Could not reach the server.
        </div>
      )}
      {error && (
        <div className="portal-alert portal-alert-error" role="alert">
          {error}
        </div>
      )}

      <form
        className="portal-form"
        onSubmit={async (event) => {
          event.preventDefault()
          const ok = await run(() => createAnnouncement({ title: title.trim(), body: body.trim() }))
          if (ok) {
            setTitle('')
            setBody('')
          }
        }}
      >
        <div className="portal-field">
          <label htmlFor="announcement-title">Title</label>
          <input
            id="announcement-title"
            className="portal-input"
            maxLength={120}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </div>
        <div className="portal-field">
          <label htmlFor="announcement-body">Message</label>
          <textarea
            id="announcement-body"
            className="portal-input"
            rows={5}
            maxLength={2000}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </div>
        <button
          type="submit"
          className="portal-btn portal-btn-primary"
          disabled={!ready || busy || !title.trim() || !body.trim()}
        >
          Publish announcement
        </button>
      </form>

      {items.map((item) => (
        <div key={item.id} className="portal-alert" style={{ justifyContent: 'space-between' }}>
          <strong>{item.title}</strong>
          <button
            type="button"
            className="portal-btn portal-btn-secondary portal-btn-sm"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`Delete "${item.title}"?`)) void run(() => deleteAnnouncement(item.id))
            }}
          >
            Delete
          </button>
        </div>
      ))}
    </div>
  )
}
