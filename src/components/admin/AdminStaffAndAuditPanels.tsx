import { useEffect, useState } from 'react'
import { Eye, EyeOff, KeyRound, ShieldAlert, Unlock, UserPlus, Users, X } from 'lucide-react'
import {
  createAdminStaff,
  fetchAdminAuditLogs,
  updateAdminStaff,
  type AuditOutcome,
  type PaginatedAuditLogsDto,
  type StaffAccountDto,
} from '../../api/admin'
import type { StaffRole } from '../../api/auth'
import { ApiClientError } from '../../api/client'
import ConfirmDialog from '../portal/ConfirmDialog'
import { formatUtcDate } from '../portal/portalFormatters'

function getOutcomeBadge(outcome: AuditOutcome): string {
  switch (outcome) {
    case 'success':
      return 'portal-badge portal-badge-success'
    case 'denied':
      return 'portal-badge portal-badge-progress'
    case 'failure':
    default:
      return 'portal-badge portal-badge-danger'
  }
}

export function AdminAuditLogsPanel() {
  const [data, setData] = useState<PaginatedAuditLogsDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    fetchAdminAuditLogs({
      outcome: outcome || undefined,
      search: search.trim() || undefined,
      page,
      page_size: 20,
    })
      .then((res) => {
        if (!active) return
        setData(res)
        setError(null)
      })
      .catch((err) => {
        if (!active) return
        setError(err instanceof ApiClientError ? err.message : 'Unable to load audit logs.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [outcome, search, page])

  return (
    <div className="portal-panel">
      <div className="portal-panel-header">
        <div>
          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            APPEND-ONLY SECURITY TRAIL
          </span>
          <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
            Security & Audit Logs
          </h2>
        </div>

        <div className="portal-filters">
          <input
            type="search"
            className="portal-input"
            placeholder="Filter event, resource, detail..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
            aria-label="Search audit logs"
          />
          <select
            className="portal-select"
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value)
              setPage(1)
            }}
            aria-label="Filter audit log outcome"
          >
            <option value="">All Outcomes</option>
            <option value="success">Success</option>
            <option value="denied">Denied</option>
            <option value="failure">Failure</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="portal-alert portal-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="portal-empty">Loading security audit trail...</div>
      ) : !data || data.items.length === 0 ? (
        <div className="portal-empty">
          <ShieldAlert size={24} />
          <strong>No matching audit records</strong>
          <span>Security events appear here as authentication and operations occur.</span>
        </div>
      ) : (
        <>
          <div className="portal-table-wrap">
            <table className="portal-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Outcome</th>
                  <th>User</th>
                  <th>Resource</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                      {formatUtcDate(log.created_at_utc)}
                    </td>
                    <td>
                      <code style={{ fontFamily: 'DM Mono, monospace', fontSize: 11.5 }}>
                        {log.event_type}
                      </code>
                    </td>
                    <td>
                      <span className={getOutcomeBadge(log.outcome)}>{log.outcome}</span>
                    </td>
                    <td>
                      {log.actor_email ? (
                        <div>
                          <div style={{ fontWeight: 600 }}>{log.actor_full_name ?? 'Staff'}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--p-text-muted)' }}>
                            {log.actor_email}
                          </div>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--p-text-dim)' }}>System / Public</span>
                      )}
                    </td>
                    <td>
                      {log.resource_type ? (
                        <div>
                          <div>{log.resource_type}</div>
                          {log.resource_public_id && (
                            <div
                              className="portal-mono"
                              style={{ color: 'var(--p-text-dim)', marginTop: 2 }}
                            >
                              {log.resource_public_id.slice(0, 18)}
                            </div>
                          )}
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td style={{ maxWidth: 280, color: 'var(--p-text-muted)' }}>
                      {log.detail ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="portal-pagination">
            <span style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
              Page {data.pagination.page} of {Math.max(1, data.pagination.total_pages)} ·{' '}
              {data.pagination.total_items} events
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </button>
              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                disabled={page >= data.pagination.total_pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

interface StaffPanelProps {
  currentUserPublicId: string
  staff: StaffAccountDto[]
  loading: boolean
  error: string | null
  onChanged: () => Promise<void>
}

export function AdminStaffPanel({
  currentUserPublicId,
  staff,
  loading,
  error,
  onChanged,
}: StaffPanelProps) {
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [renderTimeMs] = useState(() => Date.now())

  const [createOpen, setCreateOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<StaffRole>('coordinator')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [creating, setCreating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const [passwordModalUser, setPasswordModalUser] = useState<StaffAccountDto | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [resetBusy, setResetBusy] = useState(false)

  const [confirmToggleUser, setConfirmToggleUser] = useState<StaffAccountDto | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)

  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    if (fullName.trim().length < 2) {
      setFormError('Full name must be at least 2 characters.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Please provide a valid work email address.')
      return
    }
    if (password.length < 12) {
      setFormError('Password must be at least 12 characters with upper, lower, digit, and symbol.')
      return
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.')
      return
    }

    setCreating(true)
    try {
      await createAdminStaff({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        role,
        password,
        is_active: true,
      })
      setCreateOpen(false)
      setFullName('')
      setEmail('')
      setPassword('')
      setConfirmPassword('')
      setRole('coordinator')
      setActionError(null)
      setActionSuccess('Staff account created securely.')
      await onChanged()
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to create account.')
    } finally {
      setCreating(false)
    }
  }

  const handleRoleChange = async (member: StaffAccountDto, nextRole: StaffRole) => {
    setActionError(null)
    setActionSuccess(null)
    try {
      await updateAdminStaff(member.public_id, { role: nextRole })
      setActionSuccess(`Updated ${member.email} role to ${nextRole}.`)
      await onChanged()
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to update role.')
    }
  }

  const handleUnlock = async (member: StaffAccountDto) => {
    setActionError(null)
    setActionSuccess(null)
    try {
      await updateAdminStaff(member.public_id, { unlock_account: true })
      setActionSuccess(`Unlocked ${member.email}.`)
      await onChanged()
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to unlock account.')
    }
  }

  const handleConfirmToggleActive = async () => {
    if (!confirmToggleUser) return
    setConfirmBusy(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      await updateAdminStaff(confirmToggleUser.public_id, {
        is_active: !confirmToggleUser.is_active,
      })
      setActionSuccess(
        `${confirmToggleUser.is_active ? 'Deactivated' : 'Activated'} ${confirmToggleUser.email}.`,
      )
      setConfirmToggleUser(null)
      await onChanged()
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to update status.')
      setConfirmToggleUser(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!passwordModalUser) return
    setResetError(null)
    if (newPassword.length < 12) {
      setResetError('New password must be at least 12 characters with upper, lower, digit, and symbol.')
      return
    }
    if (newPassword !== confirmNewPassword) {
      setResetError('Passwords do not match.')
      return
    }
    setResetBusy(true)
    try {
      await updateAdminStaff(passwordModalUser.public_id, { new_password: newPassword })
      setActionSuccess(`Password updated for ${passwordModalUser.email}; active sessions revoked.`)
      setPasswordModalUser(null)
      setNewPassword('')
      setConfirmNewPassword('')
      await onChanged()
    } catch (err) {
      setResetError(err instanceof ApiClientError ? err.message : 'Unable to reset password.')
    } finally {
      setResetBusy(false)
    }
  }

  const filtered = staff.filter((member) => {
    if (roleFilter && member.role !== roleFilter) return false
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      member.full_name.toLowerCase().includes(q) ||
      member.email.toLowerCase().includes(q)
    )
  })

  return (
    <div className="portal-panel">
      <div className="portal-panel-header">
        <div>
          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            ACCESS CONTROL & ACCOUNTS
          </span>
          <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
            Staff Accounts
          </h2>
        </div>

        <div className="portal-filters">
          <input
            type="search"
            className="portal-input"
            placeholder="Search staff..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search staff accounts"
          />
          <select
            className="portal-select"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter staff by role"
          >
            <option value="">All Roles</option>
            <option value="admin">Administrators</option>
            <option value="coordinator">Team Coordinators</option>
          </select>
          <button
            type="button"
            className="portal-btn portal-btn-primary"
            onClick={() => {
              setFormError(null)
              setPassword('')
              setConfirmPassword('')
              setCreateOpen(true)
            }}
          >
            <UserPlus size={15} />
            Create Staff Account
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
        <div className="portal-empty">Loading staff accounts...</div>
      ) : filtered.length === 0 ? (
        <div className="portal-empty">
          <Users size={24} />
          <strong>No staff accounts match your filters</strong>
        </div>
      ) : (
        <div className="portal-table-wrap">
          <table className="portal-table">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last Login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((member) => {
                const isSelf = member.public_id === currentUserPublicId
                const isLocked =
                  Boolean(member.locked_until_utc) &&
                  new Date(member.locked_until_utc!).getTime() > renderTimeMs
                return (
                  <tr key={member.public_id}>
                    <td>
                      <strong>
                        {member.full_name} {isSelf ? '(You)' : ''}
                      </strong>
                      <div style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
                        {member.email}
                      </div>
                    </td>
                    <td>
                      <select
                        className="portal-select"
                        style={{ padding: '6px 10px', fontSize: 12, width: 'auto' }}
                        value={member.role}
                        disabled={isSelf}
                        aria-label={`Role for ${member.email}`}
                        onChange={(e) =>
                          void handleRoleChange(member, e.target.value as StaffRole)
                        }
                      >
                        <option value="coordinator">Team Coordinator</option>
                        <option value="admin">Administrator</option>
                      </select>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          className={`portal-badge ${
                            member.is_active ? 'portal-badge-success' : 'portal-badge-muted'
                          }`}
                        >
                          {member.is_active ? 'Active' : 'Inactive'}
                        </span>
                        {isLocked && (
                          <span className="portal-badge portal-badge-danger">Locked</span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
                      {formatUtcDate(member.last_login_at_utc)}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="portal-btn portal-btn-secondary portal-btn-sm"
                          onClick={() => {
                            setPasswordModalUser(member)
                            setNewPassword('')
                            setConfirmNewPassword('')
                            setResetError(null)
                          }}
                        >
                          <KeyRound size={13} />
                          Reset Password
                        </button>
                        {(isLocked || member.failed_login_attempts > 0) && (
                          <button
                            type="button"
                            className="portal-btn portal-btn-secondary portal-btn-sm"
                            onClick={() => void handleUnlock(member)}
                          >
                            <Unlock size={13} />
                            Unlock
                          </button>
                        )}
                        {!isSelf && (
                          <button
                            type="button"
                            className={`portal-btn portal-btn-sm ${
                              member.is_active ? 'portal-btn-danger' : 'portal-btn-secondary'
                            }`}
                            onClick={() => setConfirmToggleUser(member)}
                          >
                            {member.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {createOpen && (
        <div className="portal-modal-overlay" role="dialog" aria-modal="true" aria-label="Create Staff Account">
          <div className="portal-modal">
            <div className="portal-panel-header">
              <h3 className="portal-heading" style={{ fontSize: 22 }}>
                Create Staff Account
              </h3>
              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>

            <form className="portal-form" onSubmit={handleCreate}>
              <div className="portal-field">
                <label htmlFor="staff-name">Full Name *</label>
                <input
                  id="staff-name"
                  className="portal-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="portal-field">
                <label htmlFor="staff-email">Work Email *</label>
                <input
                  id="staff-email"
                  type="email"
                  className="portal-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="portal-field">
                <label htmlFor="staff-role">Permitted Role *</label>
                <select
                  id="staff-role"
                  className="portal-select"
                  value={role}
                  onChange={(e) => setRole(e.target.value as StaffRole)}
                >
                  <option value="coordinator">Team Coordinator (Restricted Dashboard)</option>
                  <option value="admin">Administrator (Full Dashboard)</option>
                </select>
              </div>
              <div className="portal-field">
                <label htmlFor="staff-pass">Initial Password *</label>
                <div className="portal-password-wrap">
                  <input
                    id="staff-pass"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="portal-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 12 chars, upper, lower, digit, symbol"
                    required
                  />
                  <button
                    type="button"
                    className="portal-password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--p-text-muted)' }}>
                  Hashed securely with Argon2id. Existing passwords are never viewable.
                </span>
              </div>
              <div className="portal-field">
                <label htmlFor="staff-pass-confirm">Confirm Password *</label>
                <input
                  id="staff-pass-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="portal-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password to confirm"
                  required
                />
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
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="portal-btn portal-btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {passwordModalUser && (
        <div className="portal-modal-overlay" role="dialog" aria-modal="true" aria-label="Reset Staff Password">
          <div className="portal-modal" style={{ maxWidth: 460 }}>
            <div className="portal-panel-header">
              <h3 className="portal-heading" style={{ fontSize: 22 }}>
                Reset Password
              </h3>
              <button
                type="button"
                className="portal-btn portal-btn-secondary portal-btn-sm"
                onClick={() => setPasswordModalUser(null)}
                aria-label="Close modal"
              >
                <X size={15} />
              </button>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--p-text-muted)' }}>
              Set a new password for <strong>{passwordModalUser.email}</strong>. All active refresh
              sessions for this user will be revoked immediately.
            </p>
            <form className="portal-form" onSubmit={handlePasswordReset}>
              <div className="portal-field">
                <label htmlFor="reset-pass">New Password *</label>
                <div className="portal-password-wrap">
                  <input
                    id="reset-pass"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="portal-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 12 chars, upper, lower, digit, symbol"
                    required
                  />
                  <button
                    type="button"
                    className="portal-password-toggle"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div className="portal-field">
                <label htmlFor="reset-pass-confirm">Confirm New Password *</label>
                <input
                  id="reset-pass-confirm"
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="portal-input"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                />
              </div>
              {resetError && (
                <div className="portal-alert portal-alert-error" role="alert">
                  <span>{resetError}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="portal-btn portal-btn-secondary"
                  onClick={() => setPasswordModalUser(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="portal-btn portal-btn-primary" disabled={resetBusy}>
                  {resetBusy ? 'Updating...' : 'Save New Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmToggleUser)}
        title={confirmToggleUser?.is_active ? 'Deactivate Staff Account' : 'Activate Staff Account'}
        description={
          confirmToggleUser?.is_active
            ? `Deactivating ${confirmToggleUser.email} immediately revokes all active sessions and prevents login.`
            : `Reactivating ${confirmToggleUser?.email} allows them to sign in again.`
        }
        confirmLabel={confirmToggleUser?.is_active ? 'Deactivate' : 'Activate'}
        danger={Boolean(confirmToggleUser?.is_active)}
        loading={confirmBusy}
        onConfirm={() => void handleConfirmToggleActive()}
        onCancel={() => setConfirmToggleUser(null)}
      />
    </div>
  )
}
