"""Validated request and response schemas for public inquiry submission."""

from datetime import datetime
from decimal import Decimal
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.models.inquiry import AudienceRole, InquiryStatus, InquiryType, OrganizationType

_PHONE_PATTERN = re.compile(r"^[+\d][\d\s().-]{6,22}$")
_CONTROL_CHARS_PATTERN = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = _CONTROL_CHARS_PATTERN.sub("", value).strip()
    return cleaned or None


class ImmersionDetailsCreate(BaseModel):
    """Institutional cohort parameters submitted with an immersion inquiry."""

    model_config = ConfigDict(extra="forbid")

    institution_name: str = Field(..., min_length=2, max_length=160)
    cohort_students: int = Field(..., ge=20, le=200)
    programme_days: int = Field(..., ge=2, le=7)
    preferred_start_month: str | None = Field(default=None, max_length=32)

    @field_validator("institution_name", "preferred_start_month")
    @classmethod
    def sanitize_strings(cls, value: str | None) -> str | None:
        return _clean_text(value)


class ProjectDetailsCreate(BaseModel):
    """Execution parameters for Live Projects or Brand Collaboration inquiries."""

    model_config = ConfigDict(extra="forbid")

    track_slug: str | None = Field(default=None, min_length=2, max_length=64)
    organization_type: OrganizationType = OrganizationType.BRAND
    target_locations: str | None = Field(default=None, max_length=200)
    estimated_timeline: str | None = Field(default=None, max_length=120)

    @field_validator("track_slug", "target_locations", "estimated_timeline")
    @classmethod
    def sanitize_strings(cls, value: str | None) -> str | None:
        return _clean_text(value)


class InquiryCreateRequest(BaseModel):
    """Strict input schema for public inquiries (blocks mass assignment via extra='forbid')."""

    model_config = ConfigDict(extra="forbid")

    inquiry_type: InquiryType
    audience_role: AudienceRole = AudienceRole.STUDENT
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr = Field(..., max_length=255)
    phone: str | None = Field(default=None, max_length=24)
    organization_name: str | None = Field(default=None, max_length=160)
    city: str | None = Field(default=None, max_length=100)
    subject: str = Field(..., min_length=3, max_length=180)
    message: str = Field(..., min_length=10, max_length=4000)
    initiative_slug: str | None = Field(default=None, max_length=64)
    source_section: Literal[
        "contact",
        "navbar",
        "ecosystem",
        "brands",
        "projects",
        "immersion",
    ] = "contact"
    consent_accepted: bool
    website: str | None = Field(default=None, max_length=100)  # Honeypot field
    immersion_details: ImmersionDetailsCreate | None = None
    project_details: ProjectDetailsCreate | None = None

    @field_validator(
        "full_name",
        "organization_name",
        "city",
        "subject",
        "message",
        "initiative_slug",
    )
    @classmethod
    def sanitize_text_fields(cls, value: str | None) -> str | None:
        return _clean_text(value)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str | None) -> str | None:
        cleaned = _clean_text(value)
        if cleaned is None:
            return None
        if not _PHONE_PATTERN.match(cleaned):
            raise ValueError("Please provide a valid contact number (digits, spaces, +, -).")
        digit_count = sum(ch.isdigit() for ch in cleaned)
        if digit_count < 7 or digit_count > 15:
            raise ValueError("Contact number must contain between 7 and 15 digits.")
        return cleaned

    @model_validator(mode="after")
    def validate_cross_field_rules(self) -> "InquiryCreateRequest":
        if not self.consent_accepted:
            raise ValueError("Consent must be accepted before submitting an inquiry.")

        if self.website:
            raise ValueError("Invalid submission payload.")

        if self.inquiry_type == InquiryType.INITIATIVE and not self.initiative_slug:
            raise ValueError("Please select an ecosystem initiative for an initiative inquiry.")

        if self.inquiry_type != InquiryType.INITIATIVE and self.initiative_slug is not None:
            raise ValueError("initiative_slug is only valid for initiative inquiries.")

        if self.inquiry_type == InquiryType.IMMERSION:
            if self.immersion_details is None:
                raise ValueError("Cohort details are required for University Immersion inquiries.")
            if not self.organization_name:
                self.organization_name = self.immersion_details.institution_name
        elif self.immersion_details is not None:
            raise ValueError("immersion_details is only valid for immersion inquiries.")

        if self.inquiry_type in (InquiryType.LIVE_PROJECT, InquiryType.BRAND_COLLABORATION):
            if not self.organization_name:
                raise ValueError("Organisation or brand name is required for collaboration and project inquiries.")

        if self.inquiry_type == InquiryType.LIVE_PROJECT:
            if self.project_details is None or not self.project_details.track_slug:
                raise ValueError("Please select a Live Project track.")

        if (
            self.inquiry_type not in (InquiryType.LIVE_PROJECT, InquiryType.BRAND_COLLABORATION)
            and self.project_details is not None
        ):
            raise ValueError("project_details is only valid for live_project or brand_collaboration inquiries.")

        return self


class InquirySubmissionResponse(BaseModel):
    """Safe confirmation response returned to public submitters (no leaked PII list)."""

    public_id: str
    reference_code: str
    inquiry_type: InquiryType
    status: InquiryStatus
    created_at_utc: datetime
    indicative_estimate_inr: Decimal | None = None
    estimate_disclaimer: str | None = None
    message: str
