"""Authentication and role-based authorization dependencies."""

from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.api.dependencies.database import get_app_settings, get_db
from app.core.config import Settings
from app.core.exceptions import AuthenticationError, AuthorizationError
from app.core.security import decode_access_token, ensure_utc, hash_client_ip, utcnow
from app.models.audit import AuditOutcome
from app.models.user import User, UserRole
from app.repositories.audit_repo import AuditRepository
from app.repositories.user_repo import UserRepository

_bearer_scheme = HTTPBearer(auto_error=False)


def resolve_client_ip(request: Request, settings: Settings) -> str | None:
    """Resolve client IP safely without blindly trusting spoofable proxy headers."""
    if settings.trust_proxy_headers:
        forwarded_for = request.headers.get("X-Forwarded-For", "")
        if forwarded_for:
            return forwarded_for.split(",")[0].strip()
    return request.client.host if request.client else None


def get_client_ip_hash(
    request: Request,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> str | None:
    """Return privacy-safe HMAC hash of client IP address."""
    return hash_client_ip(resolve_client_ip(request, settings), settings.ip_hash_pepper)


def get_current_staff_user(
    request: Request,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> User:
    """Authenticate Bearer JWT access token and return active staff user."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AuthenticationError("Authentication credentials were not provided.")

    payload = decode_access_token(credentials.credentials, settings)
    subject = str(payload.get("sub", ""))
    user = UserRepository(db).get_by_public_id(subject)

    if user is None or not user.is_active:
        raise AuthenticationError("Staff account is unavailable or inactive.")

    if user.locked_until_utc is not None and ensure_utc(user.locked_until_utc) > utcnow():
        raise AuthenticationError("Staff account is currently locked.")

    if payload.get("role") != user.role.value:
        raise AuthenticationError("Staff permissions changed. Please sign in again.")

    request.state.actor_user_id = user.id
    return user


def require_admin_user(
    request: Request,
    current_user: Annotated[User, Depends(get_current_staff_user)],
    db: Annotated[Session, Depends(get_db)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> User:
    """Enforce admin-only RBAC authorization on privileged endpoints."""
    if current_user.role != UserRole.ADMIN:
        AuditRepository(db).record(
            actor_user_id=current_user.id,
            event_type="auth.rbac.denied",
            resource_type="admin_endpoint",
            request_id=getattr(request.state, "request_id", None),
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.DENIED,
            detail=f"Role {current_user.role.value} denied admin access on {request.url.path}.",
        )
        db.commit()
        raise AuthorizationError("Administrator privileges required.")
    return current_user


def require_team_user(
    request: Request,
    current_user: Annotated[User, Depends(get_current_staff_user)],
    db: Annotated[Session, Depends(get_db)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> User:
    """Enforce team-coordinator-only RBAC authorization on Team Portal endpoints."""
    if current_user.role != UserRole.COORDINATOR:
        AuditRepository(db).record(
            actor_user_id=current_user.id,
            event_type="auth.rbac.denied",
            resource_type="team_endpoint",
            request_id=getattr(request.state, "request_id", None),
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.DENIED,
            detail=f"Role {current_user.role.value} denied team portal access on {request.url.path}.",
        )
        db.commit()
        raise AuthorizationError(
            "Team coordinator privileges are required to access the Team Portal."
        )
    return current_user
