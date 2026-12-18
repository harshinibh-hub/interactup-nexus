"""Public Speaker Booth local audio transcription and AI speaking coach review endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Request, UploadFile

from app.api.dependencies.database import get_app_settings
from app.api.dependencies.rate_limit import (
    limit_public_ai_requests,
    limit_speaker_booth_transcriptions,
)
from app.core.config import Settings
from app.schemas.ai import SpeakerBoothReviewRequest, SpeakerBoothReviewResponse
from app.schemas.speaker_booth import SpeakerBoothTranscribeResponse
from app.services.ai_service import GeminiAIService
from app.services.speaker_booth_transcription import SpeakerBoothTranscriptionService

router = APIRouter(prefix="/speaker-booth", tags=["Speaker Booth"])


def _get_ai_service(request: Request, settings: Settings) -> GeminiAIService:
    factory = getattr(request.app.state, "ai_client_factory", None)
    return GeminiAIService(settings=settings, client_factory=factory)


def _get_transcription_service(
    request: Request, settings: Settings
) -> SpeakerBoothTranscriptionService:
    factory = getattr(request.app.state, "speaker_booth_model_factory", None)
    return SpeakerBoothTranscriptionService(settings=settings, model_factory=factory)


@router.post(
    "/transcribe",
    response_model=SpeakerBoothTranscribeResponse,
    dependencies=[Depends(limit_speaker_booth_transcriptions)],
    summary="Transcribe recorded Speaker Booth microphone audio locally via Faster-Whisper",
)
def transcribe_speaker_booth_audio(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
    audio: UploadFile = File(...),
) -> SpeakerBoothTranscribeResponse:
    return _get_transcription_service(request, settings).transcribe_upload(audio)


@router.post(
    "/review",
    response_model=SpeakerBoothReviewResponse,
    dependencies=[Depends(limit_public_ai_requests)],
    summary="Generate structured Gemini AI speaking feedback from a Speaker Booth transcript",
)
def review_speaker_booth_session(
    request: Request,
    payload: SpeakerBoothReviewRequest,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> SpeakerBoothReviewResponse:
    return _get_ai_service(request, settings).review_speaker_booth(payload)
