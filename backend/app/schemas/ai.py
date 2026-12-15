"""Validated request and response schemas for Uppy AI chat and Speaker Booth AI review."""

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

_CONTROL_CHARS_PATTERN = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")

VerifiedDestinationId = Literal[
    "home",
    "about",
    "explore",
    "ecosystem",
    "pathway-compass",
    "immersion",
    "projects",
    "brands",
    "community",
    "booth",
    "streak",
    "announcements",
    "contact",
]


def _clean_text(value: str | None) -> str:
    if not value:
        return ""
    return _CONTROL_CHARS_PATTERN.sub("", value).strip()


class UppyHistoryTurn(BaseModel):
    """Single prior conversation turn supplied by the client for context."""

    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=2000)

    @field_validator("content")
    @classmethod
    def sanitize_content(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if not cleaned:
            raise ValueError("Conversation turn content cannot be empty.")
        return cleaned


class UppyChatRequest(BaseModel):
    """Public request payload for the Uppy AI assistant."""

    model_config = ConfigDict(extra="forbid")

    message: str = Field(..., min_length=1, max_length=1500)
    history: list[UppyHistoryTurn] = Field(default_factory=list, max_length=12)
    current_page: str | None = Field(default=None, max_length=64)

    @field_validator("message")
    @classmethod
    def sanitize_message(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if not cleaned:
            raise ValueError("Please enter a message for Uppy.")
        return cleaned

    @field_validator("current_page")
    @classmethod
    def sanitize_page(cls, value: str | None) -> str | None:
        cleaned = _clean_text(value)
        return cleaned or None


class UppyNavigationIntent(BaseModel):
    """Verified public navigation instruction validated against the route registry."""

    action: Literal["navigate"] = "navigate"
    destination: VerifiedDestinationId
    label: str
    href: str


class UppyChatResponse(BaseModel):
    """Validated structured response returned to the Uppy widget."""

    answer: str
    navigation: UppyNavigationIntent | None = None
    suggested_followups: list[str] = Field(default_factory=list)
    grounding_note: Literal["verified_website_info", "general_ai_response", "mixed"] = "mixed"


class UppyStatusResponse(BaseModel):
    """Public capability metadata for Uppy (never exposes secrets)."""

    configured: bool
    destinations: list[dict[str, str]]


class SpeakerBoothMetricsInput(BaseModel):
    """Client-calculated speaking metrics passed for transcript coaching context."""

    model_config = ConfigDict(extra="forbid")

    word_count: int = Field(..., ge=0, le=2000)
    estimated_wpm: int | None = Field(default=None, ge=0, le=500)
    filler_count: int = Field(default=0, ge=0, le=500)
    filler_words: list[str] = Field(default_factory=list, max_length=30)
    pause_count: int | None = Field(default=None, ge=0, le=200)
    transcript_completeness: Literal["complete", "partial", "empty", "unavailable"] = "complete"

    @field_validator("filler_words")
    @classmethod
    def sanitize_filler_words(cls, value: list[str]) -> list[str]:
        cleaned: list[str] = []
        for item in value[:30]:
            text = _clean_text(item)[:40]
            if text:
                cleaned.append(text)
        return cleaned


class SpeakerBoothReviewRequest(BaseModel):
    """Public request for Gemini-powered qualitative speaking review."""

    model_config = ConfigDict(extra="forbid")

    topic: str = Field(..., min_length=3, max_length=300)
    transcript: str = Field(..., min_length=1, max_length=6000)
    duration_seconds: int = Field(..., ge=1, le=120)
    metrics: SpeakerBoothMetricsInput

    @field_validator("topic")
    @classmethod
    def sanitize_topic(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if len(cleaned) < 3:
            raise ValueError("Speaking topic is required.")
        return cleaned

    @field_validator("transcript")
    @classmethod
    def validate_usable_transcript(cls, value: str) -> str:
        cleaned = _clean_text(value)
        words = re.findall(r"[A-Za-z0-9']+", cleaned)
        if len(words) < 5:
            raise ValueError(
                "A transcript-based AI review requires at least 5 spoken words. "
                "Complete a speaking attempt with browser speech transcription active."
            )
        return cleaned


class SpeakerBoothMetricsContext(BaseModel):
    """Metrics context echoed alongside AI coaching feedback."""

    word_count: int
    duration_seconds: int
    estimated_wpm: int | None = None


class SpeakerBoothReviewResponse(BaseModel):
    """Structured AI Speaking Coach evaluation validated via Pydantic."""

    overall_feedback: str
    topic_relevance: str
    clarity: str
    structure: str
    reasoning: str
    vocabulary: str
    strengths: list[str]
    improvements: list[str]
    better_answer_suggestion: str
    next_practice: str
    metrics_context: SpeakerBoothMetricsContext
    disclaimer: str
