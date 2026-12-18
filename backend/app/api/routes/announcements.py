"""Public announcement listing and admin-only announcement publishing routes."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Request, Response, status
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_client_ip_hash, require_admin_user
from app.api.dependencies.database import get_db
from app.models.user import User
from app.schemas.announcements import (
    AnnouncementCreateRequest,
    AnnouncementListResponse,
    AnnouncementResponse,
)
from app.services.announcement_service import AnnouncementService

router = APIRouter(tags=["Announcements"])


@router.get(
    "/announcements",
    response_model=AnnouncementListResponse,
    summary="List published InteractUp announcements newest-first",
)
def list_public_announcements(
    db: Annotated[Session, Depends(get_db)],
) -> AnnouncementListResponse:
    return AnnouncementService(db).list_public_announcements()


@router.post(
    "/admin/announcements",
    response_model=AnnouncementResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Publish a new public announcement (admin only)",
)
def create_admin_announcement(
    request: Request,
    payload: AnnouncementCreateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AnnouncementResponse:
    return AnnouncementService(db).create_announcement(
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.delete(
    "/admin/announcements/{announcement_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a published announcement (admin only)",
)
def delete_admin_announcement(
    request: Request,
    announcement_id: Annotated[str, Path(min_length=1, max_length=64)],
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> Response:
    AnnouncementService(db).delete_announcement(
        announcement_id=announcement_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
