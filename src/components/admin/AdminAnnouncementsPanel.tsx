import { useState } from 'react'
import { createAnnouncement, deleteAnnouncement, type Announcement } from '../../api/announcements'
import { ApiClientError } from '../../api/client'
import { useAnnouncements } from '../../pages/useAnnouncements'
import ConfirmDialog from '../portal/ConfirmDialog'

export default function AdminAnnouncementsPanel() {
  const { items, status, reload } = useAnnouncements()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null)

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
        <div
          key={item.id}
          className="portal-alert portal-alert-info"
          style={{ justifyContent: 'space-between', alignItems: 'center' }}
        >
          <strong>{item.title}</strong>
          <button
            type="button"
            className="portal-btn portal-btn-secondary portal-btn-sm"
            disabled={busy}
            onClick={() => setPendingDelete(item)}
          >
            Delete
          </button>
        </div>
      ))}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete announcement?"
        description={
          pendingDelete
            ? `Permanently delete "${pendingDelete.title}" from public announcements?`
            : ''
        }
        confirmLabel="Delete announcement"
        danger
        loading={busy}
        onCancel={() => {
          if (!busy) setPendingDelete(null)
        }}
        onConfirm={() => {
          if (!pendingDelete) return
          const targetId = pendingDelete.id
          void run(() => deleteAnnouncement(targetId)).then((ok) => {
            if (ok) setPendingDelete(null)
          })
        }}
      />
    </div>
  )
}
