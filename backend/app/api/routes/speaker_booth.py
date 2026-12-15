"""Public Speaker Booth AI speaking coach review endpoint."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.api.dependencies.database import get_app_settings
from app.api.dependencies.rate_limit import limit_public_ai_requests
from app.core.config import Settings
from app.schemas.ai import SpeakerBoothReviewRequest, SpeakerBoothReviewResponse
from app.services.ai_service import GeminiAIService

router = APIRouter(prefix="/speaker-booth", tags=["Speaker Booth"])


def _get_ai_service(request: Request, settings: Settings) -> GeminiAIService:
    factory = getattr(request.app.state, "ai_client_factory", None)
    return GeminiAIService(settings=settings, client_factory=factory)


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
