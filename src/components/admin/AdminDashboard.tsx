import { useCallback, useEffect, useState } from 'react'
import {
  Briefcase,
  Inbox,
  Layers,
  LayoutDashboard,
  Megaphone,
  ShieldAlert,
  Users,
} from 'lucide-react'
import {
  fetchAdminInquiries,
  fetchAdminInquiryDetail,
  fetchAdminInitiatives,
  fetchAdminOverview,
  fetchAdminStaff,
  fetchAdminTracks,
  updateAdminInquiry,
  type AdminInitiativeDto,
  type AdminOverviewDto,
  type AdminTrackDto,
  type InquiryDetailDto,
  type InquiryStatus,
  type PaginatedInquiriesDto,
  type StaffAccountDto,
} from '../../api/admin'
import { ApiClientError } from '../../api/client'
import { useAuth } from '../../context/useAuth'
import { navigate } from '../../lib/router'
import InquiryDetailDrawer from '../portal/InquiryDetailDrawer'
import { formatUtcDate, getStatusBadgeClass } from '../portal/portalFormatters'
import PortalShell, { type PortalNavItem } from '../portal/PortalShell'
import { AdminInitiativesPanel, AdminTracksPanel } from './AdminCatalogPanels'
import { AdminAuditLogsPanel, AdminStaffPanel } from './AdminStaffAndAuditPanels'
import AdminAnnouncementsPanel from './AdminAnnouncementsPanel'

type AdminTab =
  | 'overview'
  | 'inquiries'
  | 'initiatives'
  | 'tracks'
  | 'audit'
  | 'staff'
  | 'announcements'

const ADMIN_NAV: PortalNavItem[] = [
  { id: 'overview', label: 'Overview', Icon: LayoutDashboard },
  { id: 'inquiries', label: 'Inquiries', Icon: Inbox },
  { id: 'initiatives', label: 'Ecosystem', Icon: Layers },
  { id: 'tracks', label: 'Live Projects', Icon: Briefcase },
  { id: 'audit', label: 'Security & Audit', Icon: ShieldAlert },
  { id: 'staff', label: 'Staff Accounts', Icon: Users },
  { id: 'announcements', label: 'Announcements', Icon: Megaphone },
]

const TAB_TITLES: Record<AdminTab, string> = {
  overview: 'Admin Overview',
  inquiries: 'Inquiry Management',
  initiatives: 'Ecosystem Initiatives',
  tracks: 'Live Projects Management',
  audit: 'Security & Audit Logs',
  staff: 'Staff Management',
  announcements: 'Announcements',
}

export default function AdminDashboard() {
  const { user, signOut } = useAuth()
  const [activeTab, setActiveTab] = useState<AdminTab>('overview')

  const [overview, setOverview] = useState<AdminOverviewDto | null>(null)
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

  const [initiatives, setInitiatives] = useState<AdminInitiativeDto[]>([])
  const [initLoading, setInitLoading] = useState(false)
  const [initError, setInitError] = useState<string | null>(null)

  const [tracks, setTracks] = useState<AdminTrackDto[]>([])
  const [tracksLoading, setTracksLoading] = useState(false)
  const [tracksError, setTracksError] = useState<string | null>(null)

  const [staff, setStaff] = useState<StaffAccountDto[]>([])
  const [staffLoading, setStaffLoading] = useState(false)
  const [staffError, setStaffError] = useState<string | null>(null)

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true)
    setOverviewError(null)
    try {
      const data = await fetchAdminOverview()
      setOverview(data)
    } catch (err) {
      setOverviewError(
        err instanceof ApiClientError ? err.message : 'Unable to load dashboard overview.',
      )
    } finally {
      setOverviewLoading(false)
    }
  }, [])

  const loadInquiries = useCallback(async () => {
    setInqLoading(true)
    setInqError(null)
    try {
      const data = await fetchAdminInquiries({
        search: inqSearch.trim() || undefined,
        inquiry_type: inqType || undefined,
        status: inqStatus || undefined,
        page: inqPage,
        page_size: 15,
      })
      setInquiries(data)
    } catch (err) {
      setInqError(
        err instanceof ApiClientError ? err.message : 'Unable to load inquiries.',
      )
    } finally {
      setInqLoading(false)
    }
  }, [inqSearch, inqType, inqStatus, inqPage])

  const loadInitiatives = useCallback(async () => {
    setInitLoading(true)
    setInitError(null)
    try {
      setInitiatives(await fetchAdminInitiatives())
    } catch (err) {
      setInitError(
        err instanceof ApiClientError ? err.message : 'Unable to load initiatives.',
      )
    } finally {
      setInitLoading(false)
    }
  }, [])

  const loadTracks = useCallback(async () => {
    setTracksLoading(true)
    setTracksError(null)
    try {
      setTracks(await fetchAdminTracks())
    } catch (err) {
      setTracksError(
        err instanceof ApiClientError ? err.message : 'Unable to load tracks.',
      )
    } finally {
      setTracksLoading(false)
    }
  }, [])

  const loadStaff = useCallback(async () => {
    setStaffLoading(true)
    setStaffError(null)
    try {
      setStaff(await fetchAdminStaff())
    } catch (err) {
      setStaffError(
        err instanceof ApiClientError ? err.message : 'Unable to load staff accounts.',
      )
    } finally {
      setStaffLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([fetchAdminOverview(), fetchAdminStaff()])
      .then(([ov, staffRows]) => {
        if (!active) return
        setOverview(ov)
        setOverviewError(null)
        setStaff(staffRows)
        setStaffError(null)
      })
      .catch((err) => {
        if (!active) return
        setOverviewError(
          err instanceof ApiClientError ? err.message : 'Unable to load dashboard overview.',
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
    let active = true
    if (activeTab === 'inquiries') {
      fetchAdminInquiries({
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
          setInqError(err instanceof ApiClientError ? err.message : 'Unable to load inquiries.')
        })
        .finally(() => {
          if (active) setInqLoading(false)
        })
    } else if (activeTab === 'initiatives') {
      fetchAdminInitiatives()
        .then((res) => {
          if (!active) return
          setInitiatives(res)
          setInitError(null)
        })
        .catch((err) => {
          if (!active) return
          setInitError(
            err instanceof ApiClientError ? err.message : 'Unable to load initiatives.',
          )
        })
        .finally(() => {
          if (active) setInitLoading(false)
        })
    } else if (activeTab === 'tracks') {
      fetchAdminTracks()
        .then((res) => {
          if (!active) return
          setTracks(res)
          setTracksError(null)
        })
        .catch((err) => {
          if (!active) return
          setTracksError(err instanceof ApiClientError ? err.message : 'Unable to load tracks.')
        })
        .finally(() => {
          if (active) setTracksLoading(false)
        })
    } else if (activeTab === 'staff') {
      fetchAdminStaff()
        .then((res) => {
          if (!active) return
          setStaff(res)
          setStaffError(null)
        })
        .catch((err) => {
          if (!active) return
          setStaffError(
            err instanceof ApiClientError ? err.message : 'Unable to load staff accounts.',
          )
        })
        .finally(() => {
          if (active) setStaffLoading(false)
        })
    }
    return () => {
      active = false
    }
  }, [activeTab, inqSearch, inqType, inqStatus, inqPage])

  const openInquiry = async (publicId: string) => {
    setSelectedDetail(null)
    setDetailError(null)
    setDetailLoading(true)
    try {
      const detail = await fetchAdminInquiryDetail(publicId)
      setSelectedDetail(detail)
    } catch (err) {
      setDetailError(
        err instanceof ApiClientError ? err.message : 'Unable to open inquiry details.',
      )
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSaveInquiry = async (payload: {
    status?: InquiryStatus
    assigned_to_user_public_id?: string | null
    internal_note?: string
  }): Promise<InquiryDetailDto> => {
    if (!selectedDetail) {
      throw new Error('No inquiry selected')
    }
    const updated = await updateAdminInquiry(selectedDetail.public_id, payload)
    setSelectedDetail(updated)
    await Promise.all([loadOverview(), loadInquiries()])
    return updated
  }

  const handleRefresh = () => {
    if (activeTab === 'overview') void loadOverview()
    else if (activeTab === 'inquiries') void loadInquiries()
    else if (activeTab === 'initiatives') void loadInitiatives()
    else if (activeTab === 'tracks') void loadTracks()
    else if (activeTab === 'staff') void loadStaff()
    else void loadOverview()
  }

  const handleLogout = async () => {
    await signOut()
    navigate('/admin/login', { replace: true })
  }

  if (!user) return null

  return (
    <PortalShell
      portalLabel="Admin Console"
      sectionTitle={TAB_TITLES[activeTab]}
      navItems={ADMIN_NAV}
      activeTab={activeTab}
      onSelectTab={(id) => setActiveTab(id as AdminTab)}
      user={user}
      onLogout={handleLogout}
      onRefresh={handleRefresh}
      refreshing={overviewLoading || inqLoading || initLoading || tracksLoading || staffLoading}
    >
      {activeTab === 'overview' && (
        <>
          {overviewError && (
            <div className="portal-alert portal-alert-error" role="alert">
              <span>{overviewError}</span>
            </div>
          )}

          {overviewLoading && !overview ? (
            <div className="portal-empty">Loading real-time MySQL dashboard summary...</div>
          ) : overview ? (
            <>
              <div className="portal-kpi-grid">
                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    TOTAL INQUIRIES
                  </span>
                  <div className="portal-kpi-value">{overview.total_inquiries}</div>
                  <div className="portal-kpi-sub">
                    {overview.archived_inquiries} archived
                  </div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    NEW INQUIRIES
                  </span>
                  <div className="portal-kpi-value">{overview.new_inquiries}</div>
                  <div className="portal-kpi-sub">Awaiting initial triage</div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    IN-PROGRESS
                  </span>
                  <div className="portal-kpi-value">{overview.in_progress_inquiries}</div>
                  <div className="portal-kpi-sub">In review, contacted, qualified</div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    RESOLVED
                  </span>
                  <div className="portal-kpi-value">{overview.resolved_inquiries}</div>
                  <div className="portal-kpi-sub">Closed inquiries</div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    INITIATIVES
                  </span>
                  <div className="portal-kpi-value">{overview.total_initiatives}</div>
                  <div className="portal-kpi-sub">
                    {overview.active_initiatives} active in catalog
                  </div>
                </div>

                <div className="portal-kpi-card">
                  <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                    LIVE PROJECT TRACKS
                  </span>
                  <div className="portal-kpi-value">{overview.total_tracks}</div>
                  <div className="portal-kpi-sub">
                    {overview.active_tracks} active tracks · {overview.active_staff} active staff
                  </div>
                </div>
              </div>

              <div className="portal-panel">
                <div className="portal-panel-header">
                  <div>
                    <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                      RECENT ACTIVITY
                    </span>
                    <h2 className="portal-heading" style={{ fontSize: 22, marginTop: 4 }}>
                      Latest Inquiries
                    </h2>
                  </div>

                  <button
                    type="button"
                    className="portal-btn portal-btn-secondary portal-btn-sm"
                    onClick={() => setActiveTab('inquiries')}
                  >
                    View all inquiries
                  </button>
                </div>

                {overview.recent_inquiries.length === 0 ? (
                  <div className="portal-empty">
                    <Inbox size={24} />
                    <strong>No inquiries recorded yet</strong>
                    <span>Public form submissions from the website will appear here automatically.</span>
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
                        {overview.recent_inquiries.map((item) => (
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

      {activeTab === 'inquiries' && (
        <div className="portal-panel">
          <div className="portal-panel-header">
            <div>
              <span className="portal-mono" style={{ color: 'var(--p-peach)' }}>
                INQUIRY TRIAGE
              </span>
              <h2 className="portal-heading" style={{ fontSize: 24, marginTop: 4 }}>
                All Inquiries
              </h2>
            </div>

            <div className="portal-filters">
              <input
                type="search"
                className="portal-input"
                placeholder="Search reference, name, email..."
                value={inqSearch}
                onChange={(e) => {
                  setInqSearch(e.target.value)
                  setInqPage(1)
                }}
                aria-label="Search inquiries"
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
                aria-label="Filter by inquiry status"
              >
                <option value="">All Statuses</option>
                <option value="new">New</option>
                <option value="in_review">In Review</option>
                <option value="contacted">Contacted</option>
                <option value="qualified">Qualified</option>
                <option value="closed">Closed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {inqError && (
            <div className="portal-alert portal-alert-error" role="alert">
              <span>{inqError}</span>
            </div>
          )}

          {inqLoading ? (
            <div className="portal-empty">Loading inquiries...</div>
          ) : !inquiries || inquiries.items.length === 0 ? (
            <div className="portal-empty">
              <Inbox size={24} />
              <strong>No matching inquiries</strong>
              <span>Try adjusting your search or filter criteria.</span>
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
                      <th>Assignee</th>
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
                        <td style={{ maxWidth: 230 }}>{item.subject}</td>
                        <td style={{ fontSize: 12.5, color: 'var(--p-text-muted)' }}>
                          {item.assigned_to_user_name ?? 'Unassigned'}
                        </td>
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
                            Inspect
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
                  {inquiries.pagination.total_items} inquiries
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

      {activeTab === 'initiatives' && (
        <AdminInitiativesPanel
          initiatives={initiatives}
          loading={initLoading}
          error={initError}
          onChanged={async () => {
            await Promise.all([loadInitiatives(), loadOverview()])
          }}
        />
      )}

      {activeTab === 'tracks' && (
        <AdminTracksPanel
          tracks={tracks}
          loading={tracksLoading}
          error={tracksError}
          onChanged={async () => {
            await Promise.all([loadTracks(), loadOverview()])
          }}
        />
      )}

      {activeTab === 'audit' && <AdminAuditLogsPanel />}

      {activeTab === 'announcements' && <AdminAnnouncementsPanel />}

      {activeTab === 'staff' && (
        <AdminStaffPanel
          currentUserPublicId={user.public_id}
          staff={staff}
          loading={staffLoading}
          error={staffError}
          onChanged={async () => {
            await Promise.all([loadStaff(), loadOverview()])
          }}
        />
      )}

      <InquiryDetailDrawer
        mode="admin"
        inquiry={selectedDetail}
        loading={detailLoading}
        error={detailError}
        staffList={staff}
        onClose={() => {
          setSelectedDetail(null)
          setDetailError(null)
        }}
        onSave={handleSaveInquiry}
      />
    </PortalShell>
  )
}
