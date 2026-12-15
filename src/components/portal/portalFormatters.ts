import type { InquiryStatus } from '../../api/admin'

export function getStatusBadgeClass(status: InquiryStatus): string {
  switch (status) {
    case 'new':
      return 'portal-badge portal-badge-new'
    case 'in_review':
    case 'contacted':
    case 'qualified':
      return 'portal-badge portal-badge-progress'
    case 'closed':
      return 'portal-badge portal-badge-success'
    case 'archived':
    default:
      return 'portal-badge portal-badge-muted'
  }
}

export function formatUtcDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}
