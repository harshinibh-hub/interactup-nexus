"""Public Uppy AI chatbot endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.api.dependencies.database import get_app_settings, get_db
from app.api.dependencies.rate_limit import limit_public_ai_requests
from app.core.config import Settings
from app.schemas.ai import UppyChatRequest, UppyChatResponse, UppyStatusResponse
from app.services.ai_service import GeminiAIService
from app.services.website_knowledge import VERIFIED_DESTINATIONS

router = APIRouter(prefix="/assistant", tags=["Uppy AI Assistant"])


def _get_ai_service(request: Request, settings: Settings) -> GeminiAIService:
    factory = getattr(request.app.state, "ai_client_factory", None)
    return GeminiAIService(settings=settings, client_factory=factory)


@router.get(
    "/status",
    response_model=UppyStatusResponse,
    summary="Check whether AI assistant runtime credentials are configured and list verified public routes",
)
def get_assistant_status(
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> UppyStatusResponse:
    return UppyStatusResponse(
        configured=settings.has_valid_gemini_key,
        destinations=[
            {"id": item.id, "label": item.label, "href": item.href}
            for item in VERIFIED_DESTINATIONS.values()
        ],
    )


@router.post(
    "/chat",
    response_model=UppyChatResponse,
    dependencies=[Depends(limit_public_ai_requests)],
    summary="Chat with Uppy using verified InteractUp website context and safe navigation intents",
)
def chat_with_uppy(
    request: Request,
    payload: UppyChatRequest,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> UppyChatResponse:
    return _get_ai_service(request, settings).chat_with_uppy(payload, db)
