import { useState } from 'react'
import { Edit3, Layers, Plus, Trash2, X } from 'lucide-react'
import {
  createAdminInitiative,
  createAdminTrack,
  deleteAdminInitiative,
  deleteAdminTrack,
  updateAdminInitiative,
  updateAdminTrack,
  type AdminInitiativeDto,
  type AdminTrackDto,
} from '../../api/admin'
import { ApiClientError } from '../../api/client'
import ConfirmDialog from '../portal/ConfirmDialog'

const AUDIENCE_OPTIONS = ['student', 'college', 'brand', 'professional', 'founder'] as const
const PILLAR_PRESETS = [
  'Soft Skills & Stage',
  'Hard Skills & Careers',
  'Execution & Startups',
  'Wellness & Global',
]

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
}

interface InitiativesPanelProps {
  initiatives: AdminInitiativeDto[]
  loading: boolean
  error: string | null
  onChanged: () => Promise<void>
}

export function AdminInitiativesPanel({
  initiatives,
  loading,
  error,
  onChanged,
}: InitiativesPanelProps) {
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminInitiativeDto | null>(null)

  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [pillar, setPillar] = useState(PILLAR_PRESETS[0])
  const [description, setDescription] = useState('')
  const [accessNote, setAccessNote] = useState('Requires confirmation')
  const [audiences, setAudiences] = useState<string[]>(['student'])
  const [sortOrder, setSortOrder] = useState(1)
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  const [confirmTarget, setConfirmTarget] = useState<{
    type: 'delete' | 'toggle'
    item: AdminInitiativeDto
  } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setName('')
    setSlug('')
    setPillar(PILLAR_PRESETS[0])
    setDescription('')
    setAccessNote('Requires confirmation')
    setAudiences(['student'])
    setSortOrder(initiatives.length + 1)
    setIsActive(true)
    setFormError(null)
    setModalOpen(true)
  }

  const openEdit = (item: AdminInitiativeDto) => {
    setEditing(item)
    setName(item.name)
    setSlug(item.slug)
    setPillar(item.pillar)
    setDescription(item.description)
    setAccessNote(item.access_note)
    setAudiences(item.audiences.length > 0 ? item.audiences : ['student'])
    setSortOrder(item.sort_order)
    setIsActive(item.is_active)
    setFormError(null)
    setModalOpen(true)
  }

  const toggleAudience = (tag: string) => {
    setAudiences((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (name.trim().length < 2) {
      setFormError('Initiative name must be at least 2 characters.')
      return
    }
    if (!editing && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
      setFormError('Slug must use lowercase letters, numbers, and hyphens only.')
      return
    }
    if (description.trim().length < 10) {
      setFormError('Description must be at least 10 characters.')
      return
    }
    if (audiences.length === 0) {
      setFormError('Select at least one target audience.')
      return
    }

    setSaving(true)
    try {
      if (editing) {
        await updateAdminInitiative(editing.slug, {
          name: name.trim(),
          pillar: pillar.trim(),
          description: description.trim(),
          access_note: accessNote.trim(),
          audiences,
          sort_order: sortOrder,
          is_active: isActive,
        })
        setActionSuccess(`Updated initiative "${name.trim()}".`)
      } else {
        await createAdminInitiative({
          slug: slug.trim(),
          name: name.trim(),
          pillar: pillar.trim(),
          description: description.trim(),
          access_note: accessNote.trim(),
          audiences,
          sort_order: sortOrder,
          is_active: isActive,
        })
        setActionSuccess(`Created initiative "${name.trim()}".`)
      }
      setActionError(null)
      setModalOpen(false)
      await onChanged()
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to save initiative.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmTarget) return
    setConfirmBusy(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      if (confirmTarget.type === 'delete') {
        await deleteAdminInitiative(confirmTarget.item.slug)
        setActionSuccess(`Deleted initiative "${confirmTarget.item.name}".`)
      } else {
        await updateAdminInitiative(confirmTarget.item.slug, {
          is_active: !confirmTarget.item.is_active,
        })
        setActionSuccess(
          `${confirmTarget.item.is_active ? 'Deactivated' : 'Activated'} "${confirmTarget.item.name}".`,
        )
      }
      setConfirmTarget(null)
      await onChanged()
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Action could not be completed.',
      )
      setConfirmTarget(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  const filtered = initiatives.filter((item) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      item.name.toLowerCase().includes(q) ||
      item.slug.toLowerCase().includes(q) ||
      item.pillar.toLowerCase().includes(q)
    )
  })

  return (
    <div className="portal-panel">
      <div className="portal-panel-header">
        <div>
          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            ECOSYSTEM CATALOG
          </span>
          <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
            Ecosystem Initiatives
          </h2>
        </div>

        <div className="portal-filters">
          <input
            type="search"
            className="portal-input"
            placeholder="Search initiatives..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search ecosystem initiatives"
          />
          <button type="button" className="portal-btn portal-btn-primary" onClick={openCreate}>
            <Plus size={15} />
            New Initiative
          </button>
        </div>
      </div>

      {error && (
        <div className="portal-alert portal-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {actionError && (
        <div className="portal-alert portal-alert-error" role="alert">
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="portal-alert portal-alert-success" role="status">
          <span>{actionSuccess}</span>
        </div>
      )}

      {loading ? (
        <div className="portal-empty">Loading ecosystem initiatives...</div>
      ) : filtered.length === 0 ? (
        <div className="portal-empty">
          <Layers size={24} />
          <strong>No ecosystem initiatives found</strong>
          <span>Create an initiative or clear your search filter.</span>
        </div>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Initiative</th>
                <th>Pillar</th>
                <th>Audiences</th>
                <th>Status</th>
                <th>Inquiries</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.slug}>
                  <td>
                    <strong>{item.name}</strong>
                    <div className="portal-mono" style={{ color: 'var(--p-text-dim)', marginTop: 3 }}>
                      {item.slug}
                    </div>
                  </td>
                  <td>{item.pillar}</td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                      {item.audiences.map((aud) => (
                        <span key={aud} className="portal-badge portal-badge-muted">
                          {aud}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span
                      className={`portal-badge ${
                        item.is_active ? 'portal-badge-success' : 'portal-badge-muted'
                      }`}
                    >
                      {item.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{item.inquiry_count}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="portal-btn portal-btn-secondary portal-btn-sm"
                        onClick={() => openEdit(item)}
                      >
                        <Edit3 size={13} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="portal-btn portal-btn-secondary portal-btn-sm"
                        onClick={() => setConfirmTarget({ type: 'toggle', item })}
                      >
                        {item.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        className="portal-btn portal-btn-danger portal-btn-sm"
                        onClick={() => setConfirmTarget({ type: 'delete', item })}
                        aria-label={`Delete ${item.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="portal-modal-overlay" role="dialog" aria-modal="true" aria-label={editing ? 'Edit Initiative' : 'Create Initiative'}>
          <div className="portal-modal">
            <div className="portal-panel-header">
              <h3 className="portal-heading" style={{ fontSize: 22 }}>
                {editing ? `Edit ${editing.name}` : 'Create Ecosystem Initiative'}
              </h3>
              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <form className="portal-form" onSubmit={handleSubmit}>
              <div className="portal-field">
                <label htmlFor="init-name">Initiative Name *</label>
                <input
                  id="init-name"
                  className="portal-input"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    if (!editing) setSlug(slugify(e.target.value))
                  }}
                  required
                />
              </div>

              <div className="portal-detail-grid">
                <div className="portal-field">
                  <label htmlFor="init-slug">Slug *</label>
                  <input
                    id="init-slug"
                    className="portal-input"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    disabled={Boolean(editing)}
                    required
                  />
                </div>
                <div className="portal-field">
                  <label htmlFor="init-sort">Sort Order</label>
                  <input
                    id="init-sort"
                    type="number"
                    min={0}
                    max={10000}
                    className="portal-input"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                  />
                </div>
              </div>

              <div className="portal-detail-grid">
                <div className="portal-field">
                  <label htmlFor="init-pillar">Pillar *</label>
                  <input
                    id="init-pillar"
                    list="pillar-presets"
                    className="portal-input"
                    value={pillar}
                    onChange={(e) => setPillar(e.target.value)}
                    required
                  />
                  <datalist id="pillar-presets">
                    {PILLAR_PRESETS.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>
                <div className="portal-field">
                  <label htmlFor="init-access">Access Note *</label>
                  <input
                    id="init-access"
                    className="portal-input"
                    value={accessNote}
                    onChange={(e) => setAccessNote(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="portal-field">
                <label htmlFor="init-desc">Description *</label>
                <textarea
                  id="init-desc"
                  rows={3}
                  className="portal-textarea"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                />
              </div>

              <div className="portal-field">
                <label>Target Audiences *</label>
                <div className="portal-chip-group">
                  {AUDIENCE_OPTIONS.map((tag) => (
                    <label key={tag} className="portal-check-chip">
                      <input
                        type="checkbox"
                        checked={audiences.includes(tag)}
                        onChange={() => toggleAudience(tag)}
                      />
                      <span>{tag}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="portal-check-chip" style={{ width: 'fit-content' }}>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                <span>Active on public API catalog</span>
              </label>

              {formError && (
                <div className="portal-alert portal-alert-error" role="alert">
                  <span>{formError}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="portal-btn portal-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Initiative' : 'Create Initiative'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.type === 'delete'
            ? 'Delete Ecosystem Initiative'
            : confirmTarget?.item.is_active
              ? 'Deactivate Initiative'
              : 'Activate Initiative'
        }
        description={
          confirmTarget?.type === 'delete'
            ? `Are you sure you want to delete "${confirmTarget.item.name}"? Initiatives linked to existing inquiries cannot be deleted and should be deactivated instead.`
            : `${confirmTarget?.item.is_active ? 'Deactivating' : 'Activating'} "${confirmTarget?.item.name}" immediately updates its availability in the public inquiry catalog.`
        }
        confirmLabel={
          confirmTarget?.type === 'delete'
            ? 'Delete'
            : confirmTarget?.item.is_active
              ? 'Deactivate'
              : 'Activate'
        }
        danger={confirmTarget?.type === 'delete'}
        loading={confirmBusy}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  )
}

interface TracksPanelProps {
  tracks: AdminTrackDto[]
  loading: boolean
  error: string | null
  onChanged: () => Promise<void>
}

export function AdminTracksPanel({
  tracks,
  loading,
  error,
  onChanged,
}: TracksPanelProps) {
  const [search, setSearch] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<AdminTrackDto | null>(null)

  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [categoryTag, setCategoryTag] = useState('AUDIT')
  const [summary, setSummary] = useState('')
  const [detailDescription, setDetailDescription] = useState('')
  const [sortOrder, setSortOrder] = useState(1)
  const [isFeatured, setIsFeatured] = useState(false)
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  const [confirmTarget, setConfirmTarget] = useState<{
    type: 'delete' | 'toggle'
    item: AdminTrackDto
  } | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const openCreate = () => {
    setEditing(null)
    setTitle('')
    setSlug('')
    setCategoryTag('AUDIT')
    setSummary('')
    setDetailDescription('')
    setSortOrder(tracks.length + 1)
    setIsFeatured(false)
    setIsActive(true)
    setFormError(null)
    setModalOpen(true)
  }

  const openEdit = (item: AdminTrackDto) => {
    setEditing(item)
    setTitle(item.title)
    setSlug(item.slug)
    setCategoryTag(item.category_tag)
    setSummary(item.summary)
    setDetailDescription(item.detail_description)
    setSortOrder(item.sort_order)
    setIsFeatured(item.is_featured)
    setIsActive(item.is_active)
    setFormError(null)
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (title.trim().length < 2) {
      setFormError('Track title must be at least 2 characters.')
      return
    }
    if (!editing && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug.trim())) {
      setFormError('Slug must use lowercase letters, numbers, and hyphens only.')
      return
    }
    if (summary.trim().length < 5 || detailDescription.trim().length < 10) {
      setFormError('Please provide both a concise summary and detailed description (10+ chars).')
      return
    }

    setSaving(true)
    try {
      if (editing) {
        await updateAdminTrack(editing.slug, {
          category_tag: categoryTag.trim().toUpperCase(),
          title: title.trim(),
          summary: summary.trim(),
          detail_description: detailDescription.trim(),
          is_featured: isFeatured,
          is_active: isActive,
          sort_order: sortOrder,
        })
        setActionSuccess(`Updated Live Project track "${title.trim()}".`)
      } else {
        await createAdminTrack({
          slug: slug.trim(),
          category_tag: categoryTag.trim().toUpperCase(),
          title: title.trim(),
          summary: summary.trim(),
          detail_description: detailDescription.trim(),
          is_featured: isFeatured,
          is_active: isActive,
          sort_order: sortOrder,
        })
        setActionSuccess(`Created Live Project track "${title.trim()}".`)
      }
      setActionError(null)
      setModalOpen(false)
      await onChanged()
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save track.')
    } finally {
      setSaving(false)
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmTarget) return
    setConfirmBusy(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      if (confirmTarget.type === 'delete') {
        await deleteAdminTrack(confirmTarget.item.slug)
        setActionSuccess(`Deleted track "${confirmTarget.item.title}".`)
      } else {
        await updateAdminTrack(confirmTarget.item.slug, {
          is_active: !confirmTarget.item.is_active,
        })
        setActionSuccess(
          `${confirmTarget.item.is_active ? 'Deactivated' : 'Activated'} "${confirmTarget.item.title}".`,
        )
      }
      setConfirmTarget(null)
      await onChanged()
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : 'Action could not be completed.',
      )
      setConfirmTarget(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  const filtered = tracks.filter((item) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      item.slug.toLowerCase().includes(q) ||
      item.category_tag.toLowerCase().includes(q)
    )
  })

  return (
    <div className="portal-panel">
      <div className="portal-panel-header">
        <div>
          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            EXECUTION TRACKS
          </span>
          <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
            Live Project Tracks
          </h2>
        </div>

        <div className="portal-filters">
          <input
            type="search"
            className="portal-input"
            placeholder="Search tracks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search live project tracks"
          />
          <button type="button" className="portal-btn portal-btn-primary" onClick={openCreate}>
            <Plus size={15} />
            New Track
          </button>
        </div>
      </div>

      {error && (
        <div className="portal-alert portal-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {actionError && (
        <div className="portal-alert portal-alert-error" role="alert">
          <span>{actionError}</span>
        </div>
      )}
      {actionSuccess && (
        <div className="portal-alert portal-alert-success" role="status">
          <span>{actionSuccess}</span>
        </div>
      )}

      {loading ? (
        <div className="portal-empty">Loading Live Project tracks...</div>
      ) : filtered.length === 0 ? (
        <div className="portal-empty">
          <strong>No Live Project tracks found</strong>
          <span>Create a project track or clear your search filter.</span>
        </div>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Track</th>
                <th>Category</th>
                <th>Featured</th>
                <th>Status</th>
                <th>Inquiries</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.slug}>
                  <td>
                    <strong>{item.title}</strong>
                    <div style={{ fontSize: 12, color: 'var(--p-text-muted)', marginTop: 3 }}>
                      {item.summary}
                    </div>
                  </td>
                  <td>
                    <span className="portal-badge portal-badge-muted">{item.category_tag}</span>
                  </td>
                  <td>
                    <span
                      className={`portal-badge ${
                        item.is_featured ? 'portal-badge-new' : 'portal-badge-muted'
                      }`}
                    >
                      {item.is_featured ? 'Featured' : 'Standard'}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`portal-badge ${
                        item.is_active ? 'portal-badge-success' : 'portal-badge-muted'
                      }`}
                    >
                      {item.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>{item.inquiry_count}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="portal-btn portal-btn-secondary portal-btn-sm"
                        onClick={() => openEdit(item)}
                      >
                        <Edit3 size={13} />
                        Edit
                      </button>
                      <button
                        type="button"
                        className="portal-btn portal-btn-secondary portal-btn-sm"
                        onClick={() => setConfirmTarget({ type: 'toggle', item })}
                      >
                        {item.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        className="portal-btn portal-btn-danger portal-btn-sm"
                        onClick={() => setConfirmTarget({ type: 'delete', item })}
                        aria-label={`Delete ${item.title}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalOpen && (
        <div className="portal-modal-overlay" role="dialog" aria-modal="true" aria-label={editing ? 'Edit Track' : 'Create Track'}>
          <div className="portal-modal">
            <div className="portal-panel-header">
              <h3 className="portal-heading" style={{ fontSize: 22 }}>
                {editing ? `Edit ${editing.title}` : 'Create Live Project Track'}
              </h3>
              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <form className="portal-form" onSubmit={handleSubmit}>
              <div className="portal-field">
                <label htmlFor="track-title">Track Title *</label>
                <input
                  id="track-title"
                  className="portal-input"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value)
                    if (!editing) setSlug(slugify(e.target.value))
                  }}
                  required
                />
              </div>

              <div className="portal-detail-grid">
                <div className="portal-field">
                  <label htmlFor="track-slug">Slug *</label>
                  <input
                    id="track-slug"
                    className="portal-input"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value)}
                    disabled={Boolean(editing)}
                    required
                  />
                </div>
                <div className="portal-field">
                  <label htmlFor="track-cat">Category Tag *</label>
                  <input
                    id="track-cat"
                    className="portal-input"
                    value={categoryTag}
                    onChange={(e) => setCategoryTag(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="portal-field">
                <label htmlFor="track-summary">Short Summary *</label>
                <input
                  id="track-summary"
                  className="portal-input"
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  required
                />
              </div>

              <div className="portal-field">
                <label htmlFor="track-detail">Detailed Description *</label>
                <textarea
                  id="track-detail"
                  rows={3}
                  className="portal-textarea"
                  value={detailDescription}
                  onChange={(e) => setDetailDescription(e.target.value)}
                  required
                />
              </div>

              <div className="portal-detail-grid">
                <div className="portal-field">
                  <label htmlFor="track-sort">Sort Order</label>
                  <input
                    id="track-sort"
                    type="number"
                    min={0}
                    max={10000}
                    className="portal-input"
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'end' }}>
                  <label className="portal-check-chip">
                    <input
                      type="checkbox"
                      checked={isFeatured}
                      onChange={(e) => setIsFeatured(e.target.checked)}
                    />
                    <span>Featured track</span>
                  </label>
                  <label className="portal-check-chip">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                    />
                    <span>Active on public catalog</span>
                  </label>
                </div>
              </div>

              {formError && (
                <div className="portal-alert portal-alert-error" role="alert">
                  <span>{formError}</span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="portal-btn portal-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editing ? 'Save Track' : 'Create Track'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.type === 'delete'
            ? 'Delete Live Project Track'
            : confirmTarget?.item.is_active
              ? 'Deactivate Track'
              : 'Activate Track'
        }
        description={
          confirmTarget?.type === 'delete'
            ? `Are you sure you want to delete "${confirmTarget.item.title}"? Tracks referenced by project inquiries cannot be deleted and should be deactivated instead.`
            : `${confirmTarget?.item.is_active ? 'Deactivating' : 'Activating'} "${confirmTarget?.item.title}" updates its availability for new project inquiries.`
        }
        confirmLabel={
          confirmTarget?.type === 'delete'
            ? 'Delete'
            : confirmTarget?.item.is_active
              ? 'Deactivate'
              : 'Activate'
        }
        danger={confirmTarget?.type === 'delete'}
        loading={confirmBusy}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  )
}
