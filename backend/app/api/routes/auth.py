"""Staff authentication routes (login, refresh rotation, logout, profile)."""

import hmac
import secrets
from typing import Annotated

from fastapi import APIRouter, Body, Depends, Request, Response, status
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_client_ip_hash, get_current_staff_user
from app.api.dependencies.database import get_app_settings, get_db
from app.api.dependencies.rate_limit import limit_auth_attempts
from app.core.config import Settings
from app.core.exceptions import AuthenticationError, AuthorizationError
from app.models.user import User
from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    StaffUserResponse,
    TokenPairResponse,
)
from app.services.auth_service import AuthService

router = APIRouter(prefix="/auth", tags=["Staff Authentication"])

REFRESH_COOKIE_NAME = "interactup_refresh_token"
CSRF_COOKIE_NAME = "interactup_csrf_token"


def _is_cookie_transport(request: Request) -> bool:
    return request.headers.get("X-Auth-Transport", "").strip().lower() == "cookie"


def _effective_scheme(request: Request, settings: Settings) -> str:
    if settings.trust_proxy_headers:
        forwarded_proto = (
            request.headers.get("X-Forwarded-Proto", "").split(",")[0].strip().lower()
        )
        if forwarded_proto in {"http", "https"}:
            return forwarded_proto
    return request.url.scheme


def _effective_netloc(request: Request, settings: Settings) -> str:
    if settings.trust_proxy_headers:
        forwarded_host = (
            request.headers.get("X-Forwarded-Host", "").split(",")[0].strip()
        )
        if forwarded_host:
            return forwarded_host
    return request.url.netloc


def _cookie_secure(request: Request, settings: Settings) -> bool:
    return (
        settings.app_env == "production"
        or settings.cookie_samesite == "none"
        or _effective_scheme(request, settings) == "https"
    )


def _set_auth_cookies(
    *,
    response: Response,
    request: Request,
    settings: Settings,
    refresh_token: str,
) -> str:
    csrf_token = secrets.token_urlsafe(32)
    max_age = settings.refresh_token_expire_days * 86400
    secure = _cookie_secure(request, settings)
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        max_age=max_age,
        path=f"{settings.api_v1_prefix}/auth",
        domain=settings.cookie_domain,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=secure,
    )
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=max_age,
        path="/",
        domain=settings.cookie_domain,
        httponly=False,
        samesite=settings.cookie_samesite,
        secure=secure,
    )
    return csrf_token


def _clear_auth_cookies(
    *,
    response: Response,
    request: Request,
    settings: Settings,
) -> None:
    secure = _cookie_secure(request, settings)
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path=f"{settings.api_v1_prefix}/auth",
        domain=settings.cookie_domain,
        httponly=True,
        samesite=settings.cookie_samesite,
        secure=secure,
    )
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path="/",
        domain=settings.cookie_domain,
        httponly=False,
        samesite=settings.cookie_samesite,
        secure=secure,
    )


def _verify_cookie_csrf(request: Request, settings: Settings) -> None:
    origin = request.headers.get("Origin")
    if origin:
        normalized_origin = origin.rstrip("/")
        allowed = set(settings.cors_origins_list)
        scheme = _effective_scheme(request, settings)
        netloc = _effective_netloc(request, settings)
        request_origin = f"{scheme}://{netloc}".rstrip("/")
        if normalized_origin != request_origin and normalized_origin not in allowed:
            raise AuthorizationError(
                "Cross-origin request rejected.",
                code="CSRF_VALIDATION_FAILED",
            )

    cookie_csrf = request.cookies.get(CSRF_COOKIE_NAME, "")
    header_csrf = request.headers.get("X-CSRF-Token", "")
    if not cookie_csrf or not header_csrf or not hmac.compare_digest(cookie_csrf, header_csrf):
        raise AuthorizationError(
            "CSRF validation failed for cookie-authenticated session request.",
            code="CSRF_VALIDATION_FAILED",
        )


@router.post(
    "/login",
    response_model=TokenPairResponse,
    dependencies=[Depends(limit_auth_attempts)],
    summary="Authenticate staff user and issue access + refresh tokens",
)
def login(
    request: Request,
    response: Response,
    payload: LoginRequest,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> TokenPairResponse:
    result = AuthService(db, settings).login(
        email=payload.email,
        password=payload.password,
        portal=payload.portal,
        request_id=getattr(request.state, "request_id", None),
        user_agent=request.headers.get("User-Agent"),
        client_ip_hash=client_ip_hash,
    )
    if _is_cookie_transport(request) and result.refresh_token:
        csrf_token = _set_auth_cookies(
            response=response,
            request=request,
            settings=settings,
            refresh_token=result.refresh_token,
        )
        return result.model_copy(update={"refresh_token": None, "csrf_token": csrf_token})
    return result


@router.post(
    "/refresh",
    response_model=TokenPairResponse,
    dependencies=[Depends(limit_auth_attempts)],
    summary="Rotate refresh token and obtain fresh access token",
)
def refresh_tokens(
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
    payload: RefreshRequest | None = Body(default=None),
) -> TokenPairResponse:
    cookie_mode = _is_cookie_transport(request) or (
        payload is None or payload.refresh_token is None
    )
    if payload is not None and payload.refresh_token is not None:
        raw_refresh = payload.refresh_token
    else:
        cookie_token = request.cookies.get(REFRESH_COOKIE_NAME)
        if not cookie_token:
            raise AuthenticationError("Refresh session is missing or expired.")
        _verify_cookie_csrf(request, settings)
        raw_refresh = cookie_token

    result = AuthService(db, settings).refresh(
        raw_refresh_token=raw_refresh,
        request_id=getattr(request.state, "request_id", None),
        user_agent=request.headers.get("User-Agent"),
        client_ip_hash=client_ip_hash,
    )
    if cookie_mode and result.refresh_token:
        csrf_token = _set_auth_cookies(
            response=response,
            request=request,
            settings=settings,
            refresh_token=result.refresh_token,
        )
        return result.model_copy(update={"refresh_token": None, "csrf_token": csrf_token})
    return result


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke a refresh token session",
)
def logout(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_app_settings)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
    payload: LogoutRequest | None = Body(default=None),
) -> Response:
    raw_refresh: str | None = None
    if payload is not None and payload.refresh_token is not None:
        raw_refresh = payload.refresh_token
    else:
        cookie_token = request.cookies.get(REFRESH_COOKIE_NAME)
        if cookie_token:
            _verify_cookie_csrf(request, settings)
            raw_refresh = cookie_token

    if raw_refresh:
        AuthService(db, settings).logout(
            raw_refresh_token=raw_refresh,
            request_id=getattr(request.state, "request_id", None),
            client_ip_hash=client_ip_hash,
        )

    out = Response(status_code=status.HTTP_204_NO_CONTENT)
    _clear_auth_cookies(response=out, request=request, settings=settings)
    return out


@router.get(
    "/me",
    response_model=StaffUserResponse,
    summary="Retrieve authenticated staff profile",
)
def read_current_user(
    current_user: Annotated[User, Depends(get_current_staff_user)],
) -> StaffUserResponse:
    return StaffUserResponse.from_user(current_user)
