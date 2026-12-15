import { useCallback, useEffect, useState } from 'react'
import { Check, Inbox, LayoutDashboard, ShieldCheck, User, X } from 'lucide-react'
import type {
  InquiryDetailDto,
  InquiryStatus,
  PaginatedInquiriesDto,
} from '../../api/admin'
import { ApiClientError } from '../../api/client'
import {
  fetchTeamInquiries,
  fetchTeamInquiryDetail,
  fetchTeamOverview,
  updateTeamInquiry,
  type TeamOverviewDto,
} from '../../api/team'
import { useAuth } from '../../context/useAuth'
import { navigate } from '../../lib/router'
import InquiryDetailDrawer from '../portal/InquiryDetailDrawer'
import { formatUtcDate, getStatusBadgeClass } from '../portal/portalFormatters'
import PortalShell, { type PortalNavItem } from '../portal/PortalShell'

type TeamTab = 'overview' | 'assigned' | 'profile'

const TEAM_NAV: PortalNavItem[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'assigned', label: 'Assigned Inquiries', Icon: Inbox },
  { id: 'profile', label: 'Profile & Access', Icon: User },
]

const TAB_TITLES: Record<TeamTab, string> = {
  overview: 'Team Overview',
  assigned: 'Assigned Inquiries',
  profile: 'Profile & Permissions',
}

const CAPABILITY_MATRIX = [
  { label: 'View restricted team overview', allowed: true },
  { label: 'View assigned inquiries', allowed: true },
  { label: 'Update status on assigned inquiries', allowed: true },
  { label: 'Add internal coordination notes', allowed: true },
  { label: 'View unassigned or another member’s inquiries', allowed: false },
  { label: 'Reassign or archive inquiries', allowed: false },
  { label: 'Create, edit, or delete initiatives / live projects', allowed: false },
  { label: 'Manage staff accounts or view security audit logs', allowed: false },
]

export default function TeamDashboard() {
  const { user, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState<TeamTab>('overview')

  const [overview, setOverview] = useState<TeamOverviewDto | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(true)
  const [overviewError, setOverviewError] = useState<string | null>(null)

  const [inquiries, setInquiries] = useState<PaginatedInquiriesDto | null>(null)
  const [inqLoading, setInqLoading] = useState(false)
  const [inqError, setInqError] = useState<string | null>(null)
  const [inqSearch, setInqSearch] = useState('')
  const [inqType, setInqType] = useState('')
  const [inqStatus, setInqStatus] = useState('')
  const [inqPage, setInqPage] = useState(1)

  const [selectedDetail, setSelectedDetail] = useState<InquiryDetailDto | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true)
    setOverviewError(null)
    try {
      setOverview(await fetchTeamOverview())
    } catch (err) {
      setOverviewError(
        err instanceof ApiClientError ? err.message : 'Unable to load team overview.',
      )
    } finally {
      setOverviewLoading(false)
    }
  }, [])

  const loadAssigned = useCallback(async () => {
    setInqLoading(true)
    setInqError(null)
    try {
      const data = await fetchTeamInquiries({
        search: inqSearch.trim() || undefined,
        inquiry_type: inqType || undefined,
        status: inqStatus || undefined,
        page: inqPage,
        page_size: 15,
      })
      setInquiries(data)
    } catch (err) {
      setInqError(
        err instanceof ApiClientError ? err.message : 'Unable to load assigned inquiries.',
      )
    } finally {
      setInqLoading(false)
    }
  }, [inqSearch, inqType, inqStatus, inqPage])

  useEffect(() => {
    let active = true
    fetchTeamOverview()
      .then((res) => {
        if (!active) return
        setOverview(res)
        setOverviewError(null)
      })
      .catch((err) => {
        if (!active) return
        setOverviewError(
          err instanceof ApiClientError ? err.message : 'Unable to load team overview.',
        )
      })
      .finally(() => {
        if (active) setOverviewLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (activeTab !== 'assigned') return
    let active = true
    fetchTeamInquiries({
      search: inqSearch.trim() || undefined,
      inquiry_type: inqType || undefined,
      status: inqStatus || undefined,
      page: inqPage,
      page_size: 15,
    })
      .then((res) => {
        if (!active) return
        setInquiries(res)
        setInqError(null)
      })
      .catch((err) => {
        if (!active) return
        setInqError(
          err instanceof ApiClientError ? err.message : 'Unable to load assigned inquiries.',
        )
      })
      .finally(() => {
        if (active) setInqLoading(false)
      })
    return () => {
      active = false
    }
  }, [activeTab, inqSearch, inqType, inqStatus, inqPage])

  const openInquiry = async (publicId: string) => {
    setSelectedDetail(null)
    setDetailError(null)
    setDetailLoading(true)
    try {
      const detail = await fetchTeamInquiryDetail(publicId)
      setSelectedDetail(detail)
    } catch (err) {
      setDetailError(
        err instanceof ApiClientError ? err.message : 'Unable to load inquiry details.',
      )
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSaveInquiry = async (payload: {
    status?: InquiryStatus
    internal_note?: string
  }): Promise<InquiryDetailDto> => {
    if (!selectedDetail) {
      throw new Error('No inquiry selected')
    }
    if (payload.status === 'archived') {
      throw new Error('Team members cannot archive inquiries.')
    }
    const updated = await updateTeamInquiry(selectedDetail.public_id, {
      status: payload.status,
      internal_note: payload.internal_note,
    })
    setSelectedDetail(updated)
    await Promise.all([loadOverview(), loadAssigned()])
    return updated
  }

  const handleRefresh = () => {
    if (activeTab === 'assigned') void loadAssigned()
    else void loadOverview()
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/team/login', { replace: true })
  }

  if (!user) return null

  return (
    <PortalShell
      portalLabel="Team Workspace"
      sectionTitle={TAB_TITLES[activeTab]}
      navItems={TEAM_NAV}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as TeamTab)}
      user={user}
      onLogout={handleLogout}
      onRefresh={handleRefresh}
      refreshing={overviewLoading || inqLoading}
    >
      {activeTab === 'overview' && (
        <>
          {overviewError && (
            <div className="portal-alert portal-alert-error" role="alert">
              <span>{overviewError}</span>
            </div>
          )}

          {overviewLoading && !overview ? (
            <div className="portal-empty">Loading assigned queue summary...</div>
          ) : overview ? (
            <>
              <div className="portal-kpi-grid">
                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    ASSIGNED TO YOU
                  </span>
                  <div className="portal-kpi-value">{overview.assigned_total}</div>
                  <div className="portal-kpi-sub">Active assigned inquiries</div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    NEWLY ASSIGNED
                  </span>
                  <div className="portal-kpi-value">{overview.assigned_new}</div>
                  <div className="portal-kpi-sub">Needs first review</div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    IN-PROGRESS
                  </span>
                  <div className="portal-kpi-value">{overview.assigned_in_progress}</div>
                  <div className="portal-kpi-sub">In review, contacted, qualified</div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    RESOLVED
                  </span>
                  <div className="portal-kpi-value">{overview.assigned_resolved}</div>
                  <div className="portal-kpi-sub">Completed by you</div>
                </div>
              </div>

              <div className="portal-panel">
                <div className="portal-panel-header">
                  <div>
                    <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                      RECENT ASSIGNED WORK
                    </span>
                    <h2 className="portal-heading" style={{ fontSize: 22, marginTop: 4 }}>
                      Your Latest Assigned Inquiries
                    </h2>
                  </div>

                  <button
                    type="button"
                    className="portal-btn portal-btn-secondary portal-btn-sm"
                    onClick={() => setActiveTab('assigned')}
                  >
                    Open full queue
                  </button>
                </div>

                {overview.recent_assigned_inquiries.length === 0 ? (
                  <div className="portal-empty">
                    <Inbox size={24} />
                    <strong>No inquiries assigned to you yet</strong>
                    <span>
                      Inquiries assigned to your account by an administrator will appear here.
                    </span>
                  </div>
                ) : (
                  <div className="portal-table-wrap">
                    <table className="portal-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Submitter</th>
                          <th>Type</th>
                          <th>Subject</th>
                          <th>Status</th>
                          <th>Submitted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.recent_assigned_inquiries.map((item) => (
                          <tr
                            key={item.public_id}
                            style={{ cursor: 'pointer' }}
                            onClick={() => void openInquiry(item.public_id)}
                          >
                            <td>
                              <code style={{ fontFamily: 'DM Mono, monospace', color: 'var(--p-peach)' }}>
                                {item.reference_code}
                              </code>
                            </td>
                            <td>
                              <strong>{item.full_name}</strong>
                              <div style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
                                {item.email}
                              </div>
                            </td>
                            <td>{item.inquiry_type.replace('_', ' ')}</td>
                            <td>{item.subject}</td>
                            <td>
                              <span className={getStatusBadgeClass(item.status)}>
                                {item.status.replace('_', ' ')}
                              </span>
                            </td>
                            <td style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
                              {formatUtcDate(item.created_at_utc)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : null}
        </>
      )}

      {activeTab === 'assigned' && (
        <div className="portal-panel">
          <div className="portal-panel-header">
            <div>
              <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                RESTRICTED QUEUE
              </span>
              <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
                Assigned Inquiries
              </h2>
            </div>

            <div className="portal-filters">
              <input
                type="search"
                className="portal-input"
                placeholder="Search assigned..."
                value={inqSearch}
                onChange={(e) => {
                  setInqSearch(e.target.value)
                  setInqPage(1)
                }}
                aria-label="Search assigned inquiries"
              />
              <select
                className="portal-select"
                value={inqType}
                onChange={(e) => {
                  setInqType(e.target.value)
                  setInqPage(1)
                }}
                aria-label="Filter by inquiry type"
              >
                <option value="">All Types</option>
                <option value="general">General</option>
                <option value="initiative">Initiative</option>
                <option value="brand_collaboration">Brand Collaboration</option>
                <option value="live_project">Live Project</option>
                <option value="immersion">University Immersion</option>
              </select>
              <select
                className="portal-select"
                value={inqStatus}
                onChange={(e) => {
                  setInqStatus(e.target.value)
                  setInqPage(1)
                }}
                aria-label="Filter by status"
              >
                <option value="">All Permitted Statuses</option>
                <option value="new">New</option>
                <option value="in_review">In Review</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>

          {inqError && (
            <div className="portal-alert portal-alert-error" role="alert">
              <span>{inqError}</span>
            </div>
          )}

          {inqLoading ? (
            <div className="portal-empty">Loading assigned inquiries...</div>
          ) : !inquiries || inquiries.items.length === 0 ? (
            <div className="portal-empty">
              <Inbox size={24} />
              <strong>No assigned inquiries found</strong>
              <span>Only inquiries assigned specifically to you are accessible here.</span>
            </div>
          ) : (
            <>
              <div className="portal-table-wrap">
                <table className="portal-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>Contact</th>
                      <th>Type</th>
                      <th>Subject</th>
                      <th>Status</th>
                      <th>Submitted</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inquiries.items.map((item) => (
                      <tr key={item.public_id}>
                        <td>
                          <code style={{ fontFamily: 'DM Mono, monospace', color: 'var(--p-peach)' }}>
                            {item.reference_code}
                          </code>
                        </td>
                        <td>
                          <strong>{item.full_name}</strong>
                          <div style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
                            {item.email}
                          </div>
                        </td>
                        <td>{item.inquiry_type.replace('_', ' ')}</td>
                        <td style={{ maxWidth: 250 }}>{item.subject}</td>
                        <td>
                          <span className={getStatusBadgeClass(item.status)}>
                            {item.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--p-text-muted)', whiteSpace: 'nowrap' }}>
                          {formatUtcDate(item.created_at_utc)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="portal-btn portal-btn-secondary portal-btn-sm"
                            onClick={() => void openInquiry(item.public_id)}
                          >
                            Update
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="portal-pagination">
                <span style={{ fontSize: 12, color: 'var(--p-text-muted)' }}>
                  Page {inquiries.pagination.page} of {Math.max(1, inquiries.pagination.total_pages)} ·{' '}
                  {inquiries.pagination.total_items} assigned
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="portal-btn portal-btn-secondary portal-btn-sm"
                    disabled={inqPage <= 1}
                    onClick={() => setInqPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="portal-btn portal-btn-secondary portal-btn-sm"
                    disabled={inqPage >= inquiries.pagination.total_pages}
                    onClick={() => setInqPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'profile' && (
        <div className="portal-panel">
          <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
            STAFF IDENTITY & ROLE BOUNDARY
          </span>
          <h2 className="portal-heading" style={{ fontSize: 24 }}>
            Your Team Profile
          </h2>

          <div className="portal-detail-grid">
            <div className="portal-detail-box">
              <span>FULL NAME</span>
              <strong>{user.full_name}</strong>
            </div>
            <div className="portal-detail-box">
              <span>EMAIL ADDRESS</span>
              <strong>{user.email}</strong>
            </div>
            <div className="portal-detail-box">
              <span>ROLE</span>
              <strong>{user.role === 'admin' ? 'Administrator' : 'Team Coordinator'}</strong>
            </div>
            <div className="portal-detail-box">
              <span>LAST SIGN-IN</span>
              <strong>{formatUtcDate(user.last_login_at_utc)}</strong>
            </div>
          </div>

          <div style={{ marginTop: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <ShieldCheck size={16} color="var(--p-peach)" />
              <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                TEAM PORTAL PERMISSIONS
              </span>
            </div>

            <div className="portal-table-wrap">
              <table className="portal-table">
                <thead>
                  <tr>
                    <th>Capability</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {CAPABILITY_MATRIX.map((cap) => (
                    <tr key={cap.label}>
                      <td>{cap.label}</td>
                      <td>
                        <span
                          className={`portal-badge ${
                            cap.allowed ? 'portal-badge-success' : 'portal-badge-muted'
                          }`}
                        >
                          {cap.allowed ? <Check size={12} /> : <X size={12} />}
                          {cap.allowed ? 'Permitted' : 'Admin Only'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      <InquiryDetailDrawer
        mode="team"
        inquiry={selectedDetail}
        loading={detailLoading}
        error={detailError}
        onClose={() => {
          setSelectedDetail(null)
          setDetailError(null)
        }}
        onSave={handleSaveInquiry}
      />
    </PortalShell>
  )
}
