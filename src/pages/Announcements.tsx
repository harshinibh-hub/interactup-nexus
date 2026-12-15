import { Megaphone } from 'lucide-react'
import { useAnnouncements } from './useAnnouncements'
import './pages.css'

export default function Announcements() {
  const { items, status, reload } = useAnnouncements()

  return (
    <section className="destination-section page-section" id="announcements">
      <span className="section-kicker">ANNOUNCEMENTS</span>
      <h2>News from InteractUp.</h2>

      {status === 'loading' && <p role="status">Loading announcements…</p>}

      {status === 'error' && (
        <div className="empty-state" role="alert">
          <strong>Couldn't load announcements</strong>
          <span>Check your connection and try again.</span>
          <button type="button" className="ghost-button" onClick={reload}>
            Try again
          </button>
        </div>
      )}

      {status !== 'loading' && status !== 'error' && items.length === 0 && (
        <div className="empty-state">
          <Megaphone size={28} />
          <strong>No announcements yet</strong>
          <span>New updates will appear here as soon as they are published.</span>
        </div>
      )}

      {items.map((item) => (
        <article className="announcement" key={item.id}>
          <time dateTime={item.published_at_utc}>
            {new Date(item.published_at_utc).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
          </time>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </article>
      ))}
    </section>
  )
}
