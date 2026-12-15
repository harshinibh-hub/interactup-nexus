import { useState } from 'react'
import { CheckCircle2, Loader2, Save, X } from 'lucide-react'
import type {
  InquiryDetailDto,
  InquiryStatus,
  StaffAccountDto,
} from '../../api/admin'
import { ApiClientError } from '../../api/client'
import { formatUtcDate, getStatusBadgeClass } from './portalFormatters'

const ALL_STATUSES: { value: InquiryStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'in_review', label: 'In Review' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'closed', label: 'Closed / Resolved' },
  { value: 'archived', label: 'Archived' },
]

interface InquiryTriageFormProps {
  mode: 'admin' | 'team'
  inquiry: InquiryDetailDto
  staffList: StaffAccountDto[]
  onSave: (payload: {
    status?: InquiryStatus
    assigned_to_user_public_id?: string | null
    internal_note?: string
  }) => Promise<InquiryDetailDto>
}

function InquiryTriageForm({
  mode,
  inquiry,
  staffList,
  onSave,
}: InquiryTriageFormProps) {
  const [status, setStatus] = useState<InquiryStatus>(inquiry.status)
  const [assignee, setAssignee] = useState<string>(
    inquiry.assigned_to_user_public_id ?? '',
  )
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)

  const availableStatuses =
    mode === 'admin'
      ? ALL_STATUSES
      : ALL_STATUSES.filter((item) => item.value !== 'archived')

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaveError(null)
    setSaveSuccess(null)

    const payload: {
      status?: InquiryStatus
      assigned_to_user_public_id?: string | null
      internal_note?: string
    } = {}

    if (status !== inquiry.status) {
      payload.status = status
    }
    if (mode === 'admin') {
      const currentAssignee = inquiry.assigned_to_user_public_id ?? ''
      if (assignee !== currentAssignee) {
        payload.assigned_to_user_public_id = assignee || null
      }
    }
    if (note.trim()) {
      payload.internal_note = note.trim()
    }

    if (Object.keys(payload).length === 0) {
      setSaveError('Change status, assignee, or add an internal note before saving.')
      return
    }

    setSaving(true)
    try {
      await onSave(payload)
      setNote('')
      setSaveSuccess('Inquiry record updated successfully.')
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSaveError(err.message)
      } else {
        setSaveError('Unable to update inquiry right now.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="portal-panel" onSubmit={handleSave}>
      <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
        TRIAGE & RESPONSE UPDATE
      </span>

      <div className="portal-detail-grid">
        <div className="portal-field">
          <label htmlFor="drawer-status">Inquiry Status</label>
          <select
            id="drawer-status"
            className="portal-select"
            value={status}
            onChange={(e) => setStatus(e.target.value as InquiryStatus)}
            disabled={saving}
          >
            {availableStatuses.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {mode === 'admin' && (
          <div className="portal-field">
            <label htmlFor="drawer-assignee">Assigned Staff Member</label>
            <select
              id="drawer-assignee"
              className="portal-select"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
              disabled={saving}
            >
              <option value="">Unassigned</option>
              {staffList
                .filter((s) => s.is_active)
                .map((member) => (
                  <option key={member.public_id} value={member.public_id}>
                    {member.full_name} ({member.role})
                  </option>
                ))}
            </select>
          </div>
        )}
      </div>

      <div className="portal-field">
        <label htmlFor="drawer-note">Add Internal Note (Optional)</label>
        <textarea
          id="drawer-note"
          rows={3}
          maxLength={2000}
          className="portal-textarea"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Record coordination progress, follow-up actions, or internal notes..."
          disabled={saving}
        />
      </div>

      {saveError && (
        <div className="portal-alert portal-alert-error" role="alert">
          <span>{saveError}</span>
        </div>
      )}

      {saveSuccess && (
        <div className="portal-alert portal-alert-success" role="status">
          <CheckCircle2 size={16} />
          <span>{saveSuccess}</span>
        </div>
      )}

      <button
        type="submit"
        className="portal-btn portal-btn-primary"
        disabled={saving}
      >
        {saving ? (
          <>
            <Loader2 size={15} className="animate-spin" />
            Saving update...
          </>
        ) : (
          <>
            <Save size={15} />
            Save Inquiry Update
          </>
        )}
      </button>
    </form>
  )
}

interface InquiryDetailDrawerProps {
  mode: 'admin' | 'team'
  inquiry: InquiryDetailDto | null
  loading: boolean
  error: string | null
  staffList?: StaffAccountDto[]
  onClose: () => void
  onSave: (payload: {
    status?: InquiryStatus
    assigned_to_user_public_id?: string | null
    internal_note?: string
  }) => Promise<InquiryDetailDto>
}

export default function InquiryDetailDrawer({
  mode,
  inquiry,
  loading,
  error,
  staffList = [],
  onClose,
  onSave,
}: InquiryDetailDrawerProps) {
  if (!inquiry && !loading && !error) return null

  return (
    <div className="portal-overlay" role="dialog" aria-modal="true" aria-label="Inquiry Details">
      <div className="portal-drawer">
        <div className="portal-panel-header">
          <div>
            <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
              {inquiry ? inquiry.reference_code : 'INQUIRY DETAIL'}
            </span>
            <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
              {inquiry ? inquiry.subject : 'Loading record...'}
            </h2>
          </div>

          <button
            type="button"
            className="portal-btn portal-btn-secondary portal-btn-sm"
            onClick={onClose}
            aria-label="Close inquiry details"
          >
            <X size={16} />
          </button>
        </div>

        {loading && (
          <div className="portal-empty">
            <Loader2 size={22} className="animate-spin" />
            <span>Loading full inquiry details...</span>
          </div>
        )}

        {error && !loading && (
          <div className="portal-alert portal-alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {inquiry && !loading && (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span className={getStatusBadgeClass(inquiry.status)}>
                {inquiry.status.replace('_', ' ')}
              </span>
              <span className="portal-badge portal-badge-muted">
                {inquiry.inquiry_type.replace('_', ' ')}
              </span>
              <span className="portal-badge portal-badge-muted">
                role: {inquiry.audience_role}
              </span>
              <span className="portal-badge portal-badge-muted">
                from #{inquiry.source_section}
              </span>
            </div>

            <div className="portal-detail-grid">
              <div className="portal-detail-box">
                <span>SUBMITTER</span>
                <strong>{inquiry.full_name}</strong>
              </div>
              <div className="portal-detail-box">
                <span>EMAIL</span>
                <strong>{inquiry.email}</strong>
              </div>
              <div className="portal-detail-box">
                <span>PHONE</span>
                <strong>{inquiry.phone ?? '—'}</strong>
              </div>
              <div className="portal-detail-box">
                <span>ORGANISATION</span>
                <strong>{inquiry.organization_name ?? '—'}</strong>
              </div>
              <div className="portal-detail-box">
                <span>CITY</span>
                <strong>{inquiry.city ?? '—'}</strong>
              </div>
              <div className="portal-detail-box">
                <span>SUBMITTED AT</span>
                <strong>{formatUtcDate(inquiry.created_at_utc)}</strong>
              </div>
            </div>

            {inquiry.initiative_name && (
              <div className="portal-detail-box">
                <span>ECOSYSTEM INITIATIVE</span>
                <strong>
                  {inquiry.initiative_name} ({inquiry.initiative_slug})
                </strong>
              </div>
            )}

            {inquiry.immersion_detail && (
              <div className="portal-detail-box">
                <span>UNIVERSITY IMMERSION COHORT DETAILS</span>
                <p>
                  Institution: <strong>{inquiry.immersion_detail.institution_name}</strong> ·{' '}
                  {inquiry.immersion_detail.cohort_students} students ·{' '}
                  {inquiry.immersion_detail.programme_days} days · Indicative Estimate:{' '}
                  <strong>
                    ₹{Number(inquiry.immersion_detail.indicative_estimate_inr).toLocaleString('en-IN')}
                  </strong>
                  {inquiry.immersion_detail.preferred_start_month
                    ? ` · Preferred: ${inquiry.immersion_detail.preferred_start_month}`
                    : ''}
                </p>
              </div>
            )}

            {inquiry.project_detail && (
              <div className="portal-detail-box">
                <span>LIVE PROJECT / COLLABORATION DETAILS</span>
                <p>
                  {inquiry.project_detail.track_title
                    ? `Track: ${inquiry.project_detail.track_title} · `
                    : ''}
                  Org Type: {inquiry.project_detail.organization_type}
                  {inquiry.project_detail.target_locations
                    ? ` · Locations: ${inquiry.project_detail.target_locations}`
                    : ''}
                  {inquiry.project_detail.estimated_timeline
                    ? ` · Timeline: ${inquiry.project_detail.estimated_timeline}`
                    : ''}
                </p>
              </div>
            )}

            <div className="portal-detail-box">
              <span>MESSAGE / BRIEF</span>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>{inquiry.message}</p>
            </div>

            <InquiryTriageForm
              key={inquiry.public_id}
              mode={mode}
              inquiry={inquiry}
              staffList={staffList}
              onSave={onSave}
            />

            <div>
              <span
                className="portal-mono"
                style={{ color: 'var(--p-text-muted)', display: 'block', marginBottom: 10 }}
              >
                STATUS HISTORY ({inquiry.status_history.length})
              </span>
              <div className="portal-history-list">
                {inquiry.status_history.map((item, index) => (
                  <div className="portal-history-item" key={`${item.created_at_utc}-${index}`}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        flexWrap: 'wrap',
                      }}
                    >
                      <strong style={{ fontSize: 12.5 }}>
                        {item.previous_status
                          ? `${item.previous_status.replace('_', ' ')} → ${item.new_status.replace('_', ' ')}`
                          : `Created as ${item.new_status.replace('_', ' ')}`}
                      </strong>
                      <span className="portal-mono" style={{ color: 'var(--p-text-dim)' }}>
                        {formatUtcDate(item.created_at_utc)}
                      </span>
                    </div>
                    {item.internal_note && (
                      <p style={{ margin: 0, fontSize: 12.5, color: 'var(--p-text-muted)' }}>
                        {item.internal_note}
                      </p>
                    )}
                    {item.changed_by_email && (
                      <span style={{ fontSize: 11, color: 'var(--p-text-dim)' }}>
                        Updated by {item.changed_by_email}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
