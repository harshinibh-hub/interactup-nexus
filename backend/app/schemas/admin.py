"""Private staff inquiry management and audit log schemas."""

from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.audit import AuditOutcome
from app.models.inquiry import AudienceRole, InquiryStatus, InquiryType, OrganizationType
from app.schemas.common import PaginationMeta


class ImmersionDetailAdminResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    institution_name: str
    cohort_students: int
    programme_days: int
    rate_per_student_day_inr: Decimal
    indicative_estimate_inr: Decimal
    preferred_start_month: str | None = None


class ProjectDetailAdminResponse(BaseModel):
    track_slug: str | None = None
    track_title: str | None = None
    organization_type: OrganizationType
    target_locations: str | None = None
    estimated_timeline: str | None = None


class InquiryStatusHistoryResponse(BaseModel):
    previous_status: InquiryStatus | None = None
    new_status: InquiryStatus
    internal_note: str | None = None
    changed_by_email: str | None = None
    created_at_utc: datetime


class AdminInquirySummaryResponse(BaseModel):
    public_id: str
    reference_code: str
    inquiry_type: InquiryType
    audience_role: AudienceRole
    full_name: str
    email: str
    organization_name: str | None = None
    subject: str
    status: InquiryStatus
    source_section: str
    assigned_to_user_public_id: str | None = None
    assigned_to_user_name: str | None = None
    assigned_to_user_email: str | None = None
    created_at_utc: datetime
    updated_at_utc: datetime


class AdminInquiryDetailResponse(AdminInquirySummaryResponse):
    phone: str | None = None
    city: str | None = None
    message: str
    initiative_slug: str | None = None
    initiative_name: str | None = None
    consent_accepted: bool
    immersion_detail: ImmersionDetailAdminResponse | None = None
    project_detail: ProjectDetailAdminResponse | None = None
    status_history: list[InquiryStatusHistoryResponse]


class PaginatedInquiriesResponse(BaseModel):
    items: list[AdminInquirySummaryResponse]
    pagination: PaginationMeta


class InquiryUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: InquiryStatus | None = None
    assigned_to_user_public_id: str | None = Field(default=None, max_length=36)
    internal_note: str | None = Field(default=None, max_length=2000)

    @field_validator("internal_note", "assigned_to_user_public_id")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class InquiryFilterParams(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: InquiryStatus | None = None
    inquiry_type: InquiryType | None = None
    search: str | None = Field(default=None, max_length=100)
    page: int = Field(default=1, ge=1, le=10000)
    page_size: int = Field(default=20, ge=1, le=100)
    sort_by: Literal["created_at_utc", "updated_at_utc", "status"] = "created_at_utc"
    sort_order: Literal["asc", "desc"] = "desc"


class SecurityAuditLogResponse(BaseModel):
    id: int
    actor_user_public_id: str | None = None
    actor_email: str | None = None
    actor_full_name: str | None = None
    event_type: str
    resource_type: str | None = None
    resource_public_id: str | None = None
    request_id: str | None = None
    outcome: AuditOutcome
    detail: str | None = None
    created_at_utc: datetime


class PaginatedAuditLogsResponse(BaseModel):
    items: list[SecurityAuditLogResponse]
    pagination: PaginationMeta
