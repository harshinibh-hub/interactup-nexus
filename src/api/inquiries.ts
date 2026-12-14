import { apiRequest } from './client'
import type {
  EcosystemOverviewResponse,
  InquiryCreatePayload,
  InquiryPrefillDetail,
  InquirySubmissionResponse,
  LiveProjectsOverviewResponse,
} from './types'

export const PREFILL_INQUIRY_EVENT = 'interactup:prefill-inquiry'

export function dispatchInquiryPrefill(detail: InquiryPrefillDetail): void {
  window.dispatchEvent(
    new CustomEvent<InquiryPrefillDetail>(PREFILL_INQUIRY_EVENT, { detail }),
  )
}

export async function fetchEcosystemCatalog(
  signal?: AbortSignal,
): Promise<EcosystemOverviewResponse> {
  return apiRequest<EcosystemOverviewResponse>('/api/v1/ecosystem/initiatives', {
    method: 'GET',
    signal,
  })
}

export async function fetchLiveProjectTracks(
  signal?: AbortSignal,
): Promise<LiveProjectsOverviewResponse> {
  return apiRequest<LiveProjectsOverviewResponse>('/api/v1/projects/tracks', {
    method: 'GET',
    signal,
  })
}

export async function submitPublicInquiry(
  payload: InquiryCreatePayload,
  signal?: AbortSignal,
): Promise<InquirySubmissionResponse> {
  return apiRequest<InquirySubmissionResponse>('/api/v1/inquiries', {
    method: 'POST',
    body: payload,
    signal,
  })
}
