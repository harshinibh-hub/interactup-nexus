import { authenticatedRequest } from './auth'
import type {
  InquiryDetailDto,
  InquiryStatus,
  InquirySummaryDto,
  PaginatedInquiriesDto,
} from './admin'

export interface TeamOverviewDto {
  assigned_total: number
  assigned_new: number
  assigned_in_progress: number
  assigned_resolved: number
  status_breakdown: Record<string, number>
  recent_assigned_inquiries: InquirySummaryDto[]
  permissions: string[]
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v))
    }
  }
  const encoded = qs.toString()
  return encoded ? `?${encoded}` : ''
}

export function fetchTeamOverview(signal?: AbortSignal): Promise<TeamOverviewDto> {
  return authenticatedRequest<TeamOverviewDto>('/api/v1/team/overview', {
    method: 'GET',
    signal,
  })
}

export function fetchTeamInquiries(params: {
  status?: string
  inquiry_type?: string
  search?: string
  page?: number
  page_size?: number
  sort_by?: 'created_at_utc' | 'updated_at_utc' | 'status'
  sort_order?: 'asc' | 'desc'
}): Promise<PaginatedInquiriesDto> {
  return authenticatedRequest<PaginatedInquiriesDto>(
    `/api/v1/team/inquiries${buildQuery(params)}`,
    { method: 'GET' },
  )
}

export function fetchTeamInquiryDetail(publicId: string): Promise<InquiryDetailDto> {
  return authenticatedRequest<InquiryDetailDto>(
    `/api/v1/team/inquiries/${encodeURIComponent(publicId)}`,
    { method: 'GET' },
  )
}

export function updateTeamInquiry(
  publicId: string,
  payload: {
    status?: Exclude<InquiryStatus, 'archived'>
    internal_note?: string
  },
): Promise<InquiryDetailDto> {
  return authenticatedRequest<InquiryDetailDto>(
    `/api/v1/team/inquiries/${encodeURIComponent(publicId)}`,
    { method: 'PATCH', body: payload },
  )
}
