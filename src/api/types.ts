export type InquiryType =
  | 'general'
  | 'initiative'
  | 'brand_collaboration'
  | 'live_project'
  | 'immersion'

export type AudienceRole =
  | 'student'
  | 'college'
  | 'brand'
  | 'professional'
  | 'founder'
  | 'other'

export type OrganizationType =
  | 'brand'
  | 'corporate'
  | 'startup'
  | 'agency'
  | 'institution'
  | 'other'

export type SourceSection =
  | 'contact'
  | 'navbar'
  | 'ecosystem'
  | 'brands'
  | 'projects'
  | 'immersion'

export interface ImmersionDetailsPayload {
  institution_name: string
  cohort_students: number
  programme_days: number
  preferred_start_month?: string
}

export interface ProjectDetailsPayload {
  track_slug?: string
  organization_type: OrganizationType
  target_locations?: string
  estimated_timeline?: string
}

export interface InquiryCreatePayload {
  inquiry_type: InquiryType
  audience_role: AudienceRole
  full_name: string
  email: string
  phone?: string
  organization_name?: string
  city?: string
  subject: string
  message: string
  initiative_slug?: string
  source_section: SourceSection
  consent_accepted: boolean
  website?: string
  immersion_details?: ImmersionDetailsPayload
  project_details?: ProjectDetailsPayload
}

export interface InquirySubmissionResponse {
  public_id: string
  reference_code: string
  inquiry_type: InquiryType
  status: string
  created_at_utc: string
  indicative_estimate_inr: string | number | null
  estimate_disclaimer: string | null
  message: string
}

export interface EcosystemInitiativeDto {
  slug: string
  name: string
  pillar: string
  description: string
  access_note: string
  audiences: string[]
  sort_order: number
}

export interface EcosystemOverviewResponse {
  pillars: string[]
  total_initiatives: number
  initiatives: EcosystemInitiativeDto[]
}

export interface LiveProjectTrackDto {
  slug: string
  category_tag: string
  title: string
  summary: string
  detail_description: string
  is_featured: boolean
  sort_order: number
}

export interface LiveProjectsOverviewResponse {
  total_tracks: number
  tracks: LiveProjectTrackDto[]
}

export interface ApiFieldError {
  field: string
  message: string
}

export interface ApiErrorBody {
  error?: {
    code?: string
    message?: string
    request_id?: string
    details?: ApiFieldError[]
  }
}

export interface InquiryPrefillDetail {
  inquiryType: InquiryType
  audienceRole?: AudienceRole
  initiativeSlug?: string
  trackSlug?: string
  cohortStudents?: number
  programmeDays?: number
  sourceSection: SourceSection
  subject?: string
}
