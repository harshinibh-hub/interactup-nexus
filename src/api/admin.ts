import { authenticatedRequest, type StaffRole } from './auth'
import type { AudienceRole, InquiryType, OrganizationType } from './types'

export type InquiryStatus =
  | 'new'
  | 'in_review'
  | 'contacted'
  | 'qualified'
  | 'closed'
  | 'archived'

export type AuditOutcome = 'success' | 'denied' | 'failure'

export interface PaginationMeta {
  page: number
  page_size: number
  total_items: number
  total_pages: number
}

export interface InquirySummaryDto {
  public_id: string
  reference_code: string
  inquiry_type: InquiryType
  audience_role: AudienceRole
  full_name: string
  email: string
  organization_name: string | null
  subject: string
  status: InquiryStatus
  source_section: string
  assigned_to_user_public_id: string | null
  assigned_to_user_name: string | null
  assigned_to_user_email: string | null
  created_at_utc: string
  updated_at_utc: string
}

export interface ImmersionDetailAdminDto {
  institution_name: string
  cohort_students: number
  programme_days: number
  rate_per_student_day_inr: string | number
  indicative_estimate_inr: string | number
  preferred_start_month: string | null
}

export interface ProjectDetailAdminDto {
  track_slug: string | null
  track_title: string | null
  organization_type: OrganizationType
  target_locations: string | null
  estimated_timeline: string | null
}

export interface InquiryStatusHistoryDto {
  previous_status: InquiryStatus | null
  new_status: InquiryStatus
  internal_note: string | null
  changed_by_email: string | null
  created_at_utc: string
}

export interface InquiryDetailDto extends InquirySummaryDto {
  phone: string | null
  city: string | null
  message: string
  initiative_slug: string | null
  initiative_name: string | null
  consent_accepted: boolean
  immersion_detail: ImmersionDetailAdminDto | null
  project_detail: ProjectDetailAdminDto | null
  status_history: InquiryStatusHistoryDto[]
}

export interface PaginatedInquiriesDto {
  items: InquirySummaryDto[]
  pagination: PaginationMeta
}

export interface AdminOverviewDto {
  total_inquiries: number
  new_inquiries: number
  in_progress_inquiries: number
  resolved_inquiries: number
  archived_inquiries: number
  status_breakdown: Record<string, number>
  total_initiatives: number
  active_initiatives: number
  total_tracks: number
  active_tracks: number
  total_staff: number
  active_staff: number
  recent_inquiries: InquirySummaryDto[]
}

export interface AdminInitiativeDto {
  slug: string
  name: string
  pillar: string
  description: string
  access_note: string
  audiences: string[]
  is_active: boolean
  sort_order: number
  inquiry_count: number
  created_at_utc: string
  updated_at_utc: string
}

export interface AdminTrackDto {
  slug: string
  category_tag: string
  title: string
  summary: string
  detail_description: string
  is_featured: boolean
  is_active: boolean
  sort_order: number
  inquiry_count: number
  created_at_utc: string
  updated_at_utc: string
}

export interface SecurityAuditLogDto {
  id: number
  actor_user_public_id: string | null
  actor_email: string | null
  actor_full_name: string | null
  event_type: string
  resource_type: string | null
  resource_public_id: string | null
  request_id: string | null
  outcome: AuditOutcome
  detail: string | null
  created_at_utc: string
}

export interface PaginatedAuditLogsDto {
  items: SecurityAuditLogDto[]
  pagination: PaginationMeta
}

export interface StaffAccountDto {
  public_id: string
  email: string
  full_name: string
  role: StaffRole
  is_active: boolean
  failed_login_attempts: number
  locked_until_utc: string | null
  last_login_at_utc: string | null
  created_at_utc: string
  updated_at_utc: string
}

function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v))
    }
  }
  const encoded = qs.toString()
  return encoded ? `?${encoded}` : ''
}

export function fetchAdminOverview(signal?: AbortSignal): Promise<AdminOverviewDto> {
  return authenticatedRequest<AdminOverviewDto>('/api/v1/admin/overview', {
    method: 'GET',
    signal,
  })
}

export function fetchAdminInquiries(params: {
  status?: string
  inquiry_type?: string
  search?: string
  page?: number
  page_size?: number
  sort_by?: 'created_at_utc' | 'updated_at_utc' | 'status'
  sort_order?: 'asc' | 'desc'
}): Promise<PaginatedInquiriesDto> {
  return authenticatedRequest<PaginatedInquiriesDto>(
    `/api/v1/admin/inquiries${buildQuery(params)}`,
    { method: 'GET' },
  )
}

export function fetchAdminInquiryDetail(publicId: string): Promise<InquiryDetailDto> {
  return authenticatedRequest<InquiryDetailDto>(
    `/api/v1/admin/inquiries/${encodeURIComponent(publicId)}`,
    { method: 'GET' },
  )
}

export function updateAdminInquiry(
  publicId: string,
  payload: {
    status?: InquiryStatus
    assigned_to_user_public_id?: string | null
    internal_note?: string
  },
): Promise<InquiryDetailDto> {
  return authenticatedRequest<InquiryDetailDto>(
    `/api/v1/admin/inquiries/${encodeURIComponent(publicId)}`,
    { method: 'PATCH', body: payload },
  )
}

export function fetchAdminInitiatives(): Promise<AdminInitiativeDto[]> {
  return authenticatedRequest<AdminInitiativeDto[]>('/api/v1/admin/initiatives', {
    method: 'GET',
  })
}

export function createAdminInitiative(payload: {
  slug: string
  name: string
  pillar: string
  description: string
  access_note: string
  audiences: string[]
  is_active: boolean
  sort_order: number
}): Promise<AdminInitiativeDto> {
  return authenticatedRequest<AdminInitiativeDto>('/api/v1/admin/initiatives', {
    method: 'POST',
    body: payload,
  })
}

export function updateAdminInitiative(
  slug: string,
  payload: Partial<{
    name: string
    pillar: string
    description: string
    access_note: string
    audiences: string[]
    is_active: boolean
    sort_order: number
  }>,
): Promise<AdminInitiativeDto> {
  return authenticatedRequest<AdminInitiativeDto>(
    `/api/v1/admin/initiatives/${encodeURIComponent(slug)}`,
    { method: 'PATCH', body: payload },
  )
}

export function deleteAdminInitiative(slug: string): Promise<void> {
  return authenticatedRequest<void>(
    `/api/v1/admin/initiatives/${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
  )
}

export function fetchAdminTracks(): Promise<AdminTrackDto[]> {
  return authenticatedRequest<AdminTrackDto[]>('/api/v1/admin/tracks', {
    method: 'GET',
  })
}

export function createAdminTrack(payload: {
  slug: string
  category_tag: string
  title: string
  summary: string
  detail_description: string
  is_featured: boolean
  is_active: boolean
  sort_order: number
}): Promise<AdminTrackDto> {
  return authenticatedRequest<AdminTrackDto>('/api/v1/admin/tracks', {
    method: 'POST',
    body: payload,
  })
}

export function updateAdminTrack(
  slug: string,
  payload: Partial<{
    category_tag: string
    title: string
    summary: string
    detail_description: string
    is_featured: boolean
    is_active: boolean
    sort_order: number
  }>,
): Promise<AdminTrackDto> {
  return authenticatedRequest<AdminTrackDto>(
    `/api/v1/admin/tracks/${encodeURIComponent(slug)}`,
    { method: 'PATCH', body: payload },
  )
}

export function deleteAdminTrack(slug: string): Promise<void> {
  return authenticatedRequest<void>(
    `/api/v1/admin/tracks/${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
  )
}

export function fetchAdminAuditLogs(params: {
  outcome?: string
  event_type?: string
  search?: string
  page?: number
  page_size?: number
}): Promise<PaginatedAuditLogsDto> {
  return authenticatedRequest<PaginatedAuditLogsDto>(
    `/api/v1/admin/audit-logs${buildQuery(params)}`,
    { method: 'GET' },
  )
}

export function fetchAdminStaff(params?: {
  role?: string
  is_active?: boolean
  search?: string
}): Promise<StaffAccountDto[]> {
  return authenticatedRequest<StaffAccountDto[]>(
    `/api/v1/admin/staff${buildQuery(params ?? {})}`,
    { method: 'GET' },
  )
}

export function createAdminStaff(payload: {
  email: string
  full_name: string
  role: StaffRole
  password: string
  is_active: boolean
}): Promise<StaffAccountDto> {
  return authenticatedRequest<StaffAccountDto>('/api/v1/admin/staff', {
    method: 'POST',
    body: payload,
  })
}

export function updateAdminStaff(
  publicId: string,
  payload: {
    full_name?: string
    role?: StaffRole
    is_active?: boolean
    unlock_account?: boolean
    new_password?: string
  },
): Promise<StaffAccountDto> {
  return authenticatedRequest<StaffAccountDto>(
    `/api/v1/admin/staff/${encodeURIComponent(publicId)}`,
    { method: 'PATCH', body: payload },
  )
}
