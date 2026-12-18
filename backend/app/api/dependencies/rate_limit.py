"""Rate-limiting dependencies for sensitive public and auth endpoints."""

from typing import Annotated

from fastapi import Depends, Request

from app.api.dependencies.auth import resolve_client_ip
from app.api.dependencies.database import get_app_settings
from app.core.config import Settings
from app.core.exceptions import RateLimitExceededError
from app.core.rate_limiter import rate_limiter


def _enforce_rate_limit(
    *,
    request: Request,
    settings: Settings,
    scope: str,
    max_requests: int,
    window_seconds: int,
) -> None:
    client_ip = resolve_client_ip(request, settings) or "unknown"
    result = rate_limiter.check_and_record(
        scope=scope,
        key=client_ip,
        max_requests=max_requests,
        window_seconds=window_seconds,
    )
    if not result.allowed:
        raise RateLimitExceededError(
            "Too many requests. Please wait a few moments before trying again.",
            headers={"Retry-After": str(result.retry_after_seconds)},
        )


def limit_public_inquiry_submissions(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> None:
    _enforce_rate_limit(
        request=request,
        settings=settings,
        scope="public_inquiry",
        max_requests=settings.rate_limit_inquiry_max,
        window_seconds=settings.rate_limit_inquiry_window_seconds,
    )


def limit_auth_attempts(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> None:
    _enforce_rate_limit(
        request=request,
        settings=settings,
        scope="staff_auth",
        max_requests=settings.rate_limit_auth_max,
        window_seconds=settings.rate_limit_auth_window_seconds,
    )


def limit_public_ai_requests(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> None:
    _enforce_rate_limit(
        request=request,
        settings=settings,
        scope="public_ai",
        max_requests=settings.rate_limit_ai_max,
        window_seconds=settings.rate_limit_ai_window_seconds,
    )


def limit_speaker_booth_transcriptions(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> None:
    _enforce_rate_limit(
        request=request,
        settings=settings,
        scope="speaker_booth_transcription",
        max_requests=settings.rate_limit_transcription_max,
        window_seconds=settings.rate_limit_transcription_window_seconds,
    )
