"""Validated response schemas for local Speaker Booth audio transcription."""

from typing import Literal

from pydantic import BaseModel


class SpeakerBoothTranscribeResponse(BaseModel):
    """Structured transcript and status returned from local Faster-Whisper transcription."""

    transcript: str
    status: Literal["completed", "no_speech"]
    language: str | None = None
    duration_seconds: float | None = None
    model: str
    word_count: int
    message: str | None = None
