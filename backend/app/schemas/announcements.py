"""Request and response schemas for public and admin announcements."""

from datetime import datetime
import re

from pydantic import BaseModel, ConfigDict, Field, field_validator

_CONTROL_CHARS_PATTERN = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def _clean_text(value: str) -> str:
    return _CONTROL_CHARS_PATTERN.sub("", value).strip()


class AnnouncementCreateRequest(BaseModel):
    """Admin request payload to publish a new public announcement."""

    model_config = ConfigDict(extra="forbid")

    title: str = Field(..., min_length=1, max_length=120)
    body: str = Field(..., min_length=1, max_length=2000)

    @field_validator("title", "body")
    @classmethod
    def sanitize_required_text(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class AnnouncementResponse(BaseModel):
    """Announcement item serialized for public display and admin management."""

    id: str
    title: str
    body: str
    published_at_utc: datetime


class AnnouncementListResponse(BaseModel):
    """Response envelope matching frontend GET /api/v1/announcements contract."""

    announcements: list[AnnouncementResponse]
