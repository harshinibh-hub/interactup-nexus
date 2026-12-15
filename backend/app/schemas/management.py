"""Schemas for Admin Dashboard management (overview, catalog CRUD, staff) and Team Dashboard."""

from datetime import datetime
import re

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.ecosystem import AudienceTag
from app.models.inquiry import InquiryStatus
from app.models.user import UserRole
from app.schemas.admin import AdminInquirySummaryResponse

_SLUG_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
_CONTROL_CHARS_PATTERN = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _clean(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = _CONTROL_CHARS_PATTERN.sub("", value).strip()
    return cleaned or None


class AdminOverviewResponse(BaseModel):
    total_inquiries: int
    new_inquiries: int
    in_progress_inquiries: int
    resolved_inquiries: int
    archived_inquiries: int
    status_breakdown: dict[str, int]
    total_initiatives: int
    active_initiatives: int
    total_tracks: int
    active_tracks: int
    total_staff: int
    active_staff: int
    recent_inquiries: list[AdminInquirySummaryResponse]


class TeamOverviewResponse(BaseModel):
    assigned_total: int
    assigned_new: int
    assigned_in_progress: int
    assigned_resolved: int
    status_breakdown: dict[str, int]
    recent_assigned_inquiries: list[AdminInquirySummaryResponse]
    permissions: list[str]


class TeamInquiryUpdateRequest(BaseModel):
    """Restricted update payload for Team members (cannot reassign or archive)."""

    model_config = ConfigDict(extra="forbid")

    status: InquiryStatus | None = None
    internal_note: str | None = Field(default=None, max_length=2000)

    @field_validator("internal_note")
    @classmethod
    def strip_note(cls, value: str | None) -> str | None:
        return _clean(value)


class AdminInitiativeResponse(BaseModel):
    slug: str
    name: str
    pillar: str
    description: str
    access_note: str
    audiences: list[AudienceTag]
    is_active: bool
    sort_order: int
    inquiry_count: int
    created_at_utc: datetime
    updated_at_utc: datetime


class InitiativeCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(..., min_length=2, max_length=64)
    name: str = Field(..., min_length=2, max_length=120)
    pillar: str = Field(..., min_length=2, max_length=80)
    description: str = Field(..., min_length=10, max_length=2000)
    access_note: str = Field(default="Requires confirmation", min_length=2, max_length=120)
    audiences: list[AudienceTag] = Field(..., min_length=1)
    is_active: bool = True
    sort_order: int = Field(default=0, ge=0, le=10000)

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _SLUG_PATTERN.match(cleaned):
            raise ValueError("Slug must contain lowercase letters, numbers, and hyphens only.")
        return cleaned

    @field_validator("name", "pillar", "description", "access_note")
    @classmethod
    def sanitize_text(cls, value: str) -> str:
        cleaned = _clean(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class InitiativeUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str | None = Field(default=None, min_length=2, max_length=120)
    pillar: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, min_length=10, max_length=2000)
    access_note: str | None = Field(default=None, min_length=2, max_length=120)
    audiences: list[AudienceTag] | None = Field(default=None, min_length=1)
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=10000)

    @field_validator("name", "pillar", "description", "access_note")
    @classmethod
    def sanitize_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class AdminTrackResponse(BaseModel):
    slug: str
    category_tag: str
    title: str
    summary: str
    detail_description: str
    is_featured: bool
    is_active: bool
    sort_order: int
    inquiry_count: int
    created_at_utc: datetime
    updated_at_utc: datetime


class TrackCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(..., min_length=2, max_length=64)
    category_tag: str = Field(..., min_length=2, max_length=40)
    title: str = Field(..., min_length=2, max_length=140)
    summary: str = Field(..., min_length=5, max_length=280)
    detail_description: str = Field(..., min_length=10, max_length=2000)
    is_featured: bool = False
    is_active: bool = True
    sort_order: int = Field(default=0, ge=0, le=10000)

    @field_validator("slug")
    @classmethod
    def validate_slug(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _SLUG_PATTERN.match(cleaned):
            raise ValueError("Slug must contain lowercase letters, numbers, and hyphens only.")
        return cleaned

    @field_validator("category_tag")
    @classmethod
    def normalize_tag(cls, value: str) -> str:
        cleaned = _clean(value)
        if not cleaned:
            raise ValueError("Category tag is required.")
        return cleaned.upper()

    @field_validator("title", "summary", "detail_description")
    @classmethod
    def sanitize_text(cls, value: str) -> str:
        cleaned = _clean(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class TrackUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    category_tag: str | None = Field(default=None, min_length=2, max_length=40)
    title: str | None = Field(default=None, min_length=2, max_length=140)
    summary: str | None = Field(default=None, min_length=5, max_length=280)
    detail_description: str | None = Field(default=None, min_length=10, max_length=2000)
    is_featured: bool | None = None
    is_active: bool | None = None
    sort_order: int | None = Field(default=None, ge=0, le=10000)

    @field_validator("category_tag")
    @classmethod
    def normalize_tag(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean(value)
        if not cleaned:
            raise ValueError("Category tag cannot be blank.")
        return cleaned.upper()

    @field_validator("title", "summary", "detail_description")
    @classmethod
    def sanitize_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class StaffAccountResponse(BaseModel):
    public_id: str
    email: str
    full_name: str
    role: UserRole
    is_active: bool
    failed_login_attempts: int
    locked_until_utc: datetime | None = None
    last_login_at_utc: datetime | None = None
    created_at_utc: datetime
    updated_at_utc: datetime


class StaffCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    email: EmailStr = Field(..., max_length=255)
    full_name: str = Field(..., min_length=2, max_length=120)
    role: UserRole = UserRole.COORDINATOR
    password: str = Field(..., min_length=12, max_length=128)
    is_active: bool = True

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator("full_name")
    @classmethod
    def sanitize_name(cls, value: str) -> str:
        cleaned = _clean(value)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned


class StaffUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    role: UserRole | None = None
    is_active: bool | None = None
    unlock_account: bool | None = None
    new_password: str | None = Field(default=None, min_length=12, max_length=128)

    @field_validator("full_name")
    @classmethod
    def sanitize_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = _clean(value)
        if not cleaned or len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned
