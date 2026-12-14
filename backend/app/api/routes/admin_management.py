"""Admin-only routes for Dashboard Overview, Ecosystem, Live Projects, and Staff management."""

from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query, Request, Response, status
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_client_ip_hash, require_admin_user
from app.api.dependencies.database import get_db
from app.models.user import User, UserRole
from app.schemas.management import (
    AdminInitiativeResponse,
    AdminOverviewResponse,
    AdminTrackResponse,
    InitiativeCreateRequest,
    InitiativeUpdateRequest,
    StaffAccountResponse,
    StaffCreateRequest,
    StaffUpdateRequest,
    TrackCreateRequest,
    TrackUpdateRequest,
)
from app.services.admin_management_service import AdminManagementService

router = APIRouter(prefix="/admin", tags=["Admin Management"])


@router.get(
    "/overview",
    response_model=AdminOverviewResponse,
    summary="Retrieve real-time Admin Dashboard summary metrics (admin only)",
)
def get_admin_overview(
    db: Annotated[Session, Depends(get_db)],
    _actor: Annotated[User, Depends(require_admin_user)],
) -> AdminOverviewResponse:
    return AdminManagementService(db).get_overview()


# ── Ecosystem Initiatives ──────────────────────────────────────────────────────


@router.get(
    "/initiatives",
    response_model=list[AdminInitiativeResponse],
    summary="List all ecosystem initiatives including inactive ones (admin only)",
)
def list_admin_initiatives(
    db: Annotated[Session, Depends(get_db)],
    _actor: Annotated[User, Depends(require_admin_user)],
) -> list[AdminInitiativeResponse]:
    return AdminManagementService(db).list_initiatives()


@router.post(
    "/initiatives",
    response_model=AdminInitiativeResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new ecosystem initiative (admin only)",
)
def create_admin_initiative(
    request: Request,
    payload: InitiativeCreateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminInitiativeResponse:
    return AdminManagementService(db).create_initiative(
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.patch(
    "/initiatives/{slug}",
    response_model=AdminInitiativeResponse,
    summary="Update or activate/deactivate an ecosystem initiative (admin only)",
)
def update_admin_initiative(
    request: Request,
    slug: Annotated[str, Path(min_length=2, max_length=64)],
    payload: InitiativeUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminInitiativeResponse:
    return AdminManagementService(db).update_initiative(
        slug=slug,
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.delete(
    "/initiatives/{slug}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an unreferenced ecosystem initiative (admin only)",
)
def delete_admin_initiative(
    request: Request,
    slug: Annotated[str, Path(min_length=2, max_length=64)],
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> Response:
    AdminManagementService(db).delete_initiative(
        slug=slug,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ── Live Project Tracks ────────────────────────────────────────────────────────


@router.get(
    "/tracks",
    response_model=list[AdminTrackResponse],
    summary="List all Live Project tracks including inactive ones (admin only)",
)
def list_admin_tracks(
    db: Annotated[Session, Depends(get_db)],
    _actor: Annotated[User, Depends(require_admin_user)],
) -> list[AdminTrackResponse]:
    return AdminManagementService(db).list_tracks()


@router.post(
    "/tracks",
    response_model=AdminTrackResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new Live Project track (admin only)",
)
def create_admin_track(
    request: Request,
    payload: TrackCreateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminTrackResponse:
    return AdminManagementService(db).create_track(
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.patch(
    "/tracks/{slug}",
    response_model=AdminTrackResponse,
    summary="Update or activate/deactivate a Live Project track (admin only)",
)
def update_admin_track(
    request: Request,
    slug: Annotated[str, Path(min_length=2, max_length=64)],
    payload: TrackUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminTrackResponse:
    return AdminManagementService(db).update_track(
        slug=slug,
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.delete(
    "/tracks/{slug}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete an unreferenced Live Project track (admin only)",
)
def delete_admin_track(
    request: Request,
    slug: Annotated[str, Path(min_length=2, max_length=64)],
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> Response:
    AdminManagementService(db).delete_track(
        slug=slug,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ── Staff Management ───────────────────────────────────────────────────────────


@router.get(
    "/staff",
    response_model=list[StaffAccountResponse],
    summary="List staff accounts and status (admin only)",
)
def list_staff_accounts(
    db: Annotated[Session, Depends(get_db)],
    _actor: Annotated[User, Depends(require_admin_user)],
    role: Annotated[UserRole | None, Query()] = None,
    is_active: Annotated[bool | None, Query()] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
) -> list[StaffAccountResponse]:
    return AdminManagementService(db).list_staff(
        role=role,
        is_active=is_active,
        search=search,
    )


@router.post(
    "/staff",
    response_model=StaffAccountResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new staff account (admin only)",
)
def create_staff_account(
    request: Request,
    payload: StaffCreateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> StaffAccountResponse:
    return AdminManagementService(db).create_staff(
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.patch(
    "/staff/{public_id}",
    response_model=StaffAccountResponse,
    summary="Update staff role, active status, lockout, or reset password (admin only)",
)
def update_staff_account(
    request: Request,
    public_id: Annotated[str, Path(min_length=32, max_length=36)],
    payload: StaffUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> StaffAccountResponse:
    return AdminManagementService(db).update_staff(
        public_id=public_id,
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
