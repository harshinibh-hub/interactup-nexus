import { AlertTriangle, X } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  if (!open) return null

  return (
    <div
      className="portal-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="portal-modal" style={{ maxWidth: 440 }}>
        <div className="portal-panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <AlertTriangle size={20} color={danger ? 'var(--p-danger-text)' : 'var(--p-peach)'} />
            <h3 id="confirm-dialog-title" className="portal-heading" style={{ fontSize: 22 }}>
              {title}
            </h3>
          </div>
          <button
            type="button"
            className="portal-btn portal-btn-secondary portal-btn-sm"
            onClick={onCancel}
            disabled={loading}
            aria-label="Close confirmation dialog"
          >
            <X size={15} />
          </button>
        </div>

        <p style={{ margin: 0, color: 'var(--p-text-muted)', fontSize: 13.5, lineHeight: 1.6 }}>
          {description}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button
            type="button"
            className="portal-btn portal-btn-secondary"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="button"
            className={`portal-btn ${danger ? 'portal-btn-danger' : 'portal-btn-primary'}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
