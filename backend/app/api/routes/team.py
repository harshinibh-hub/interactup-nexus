"""Restricted Team Dashboard routes scoped to authenticated member's assigned inquiries."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Request
from sqlalchemy.orm import Session

from app.api.dependencies.auth import get_client_ip_hash, require_team_user
from app.api.dependencies.database import get_db
from app.models.inquiry import InquiryStatus, InquiryType
from app.models.user import User
from app.schemas.admin import (
    AdminInquiryDetailResponse,
    InquiryFilterParams,
    PaginatedInquiriesResponse,
)
from app.schemas.management import TeamInquiryUpdateRequest, TeamOverviewResponse
from app.services.team_service import TeamService

router = APIRouter(prefix="/team", tags=["Team Operations"])


@router.get(
    "/overview",
    response_model=TeamOverviewResponse,
    summary="Retrieve restricted overview metrics for the authenticated team member",
)
def get_team_overview(
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_team_user)],
) -> TeamOverviewResponse:
    return TeamService(db).get_overview(actor=actor)


@router.get(
    "/inquiries",
    response_model=PaginatedInquiriesResponse,
    summary="List inquiries assigned to the authenticated team member",
)
def list_team_inquiries(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_team_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
    status: Annotated[InquiryStatus | None, Query()] = None,
    inquiry_type: Annotated[InquiryType | None, Query()] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    page: Annotated[int, Query(ge=1, le=10000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    sort_by: Annotated[
        Literal["created_at_utc", "updated_at_utc", "status"], Query()
    ] = "created_at_utc",
    sort_order: Annotated[Literal["asc", "desc"], Query()] = "desc",
) -> PaginatedInquiriesResponse:
    filters = InquiryFilterParams(
        status=status,
        inquiry_type=inquiry_type,
        search=search,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    return TeamService(db).list_assigned_inquiries(
        query=filters,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.get(
    "/inquiries/{public_id}",
    response_model=AdminInquiryDetailResponse,
    summary="View details of an inquiry assigned to the authenticated team member",
)
def get_team_inquiry_detail(
    request: Request,
    public_id: Annotated[str, Path(min_length=32, max_length=36)],
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_team_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminInquiryDetailResponse:
    return TeamService(db).get_assigned_inquiry_detail(
        public_id=public_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.patch(
    "/inquiries/{public_id}",
    response_model=AdminInquiryDetailResponse,
    summary="Update status or add internal note on an inquiry assigned to the team member",
)
def update_team_inquiry(
    request: Request,
    public_id: Annotated[str, Path(min_length=32, max_length=36)],
    payload: TeamInquiryUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_team_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminInquiryDetailResponse:
    return TeamService(db).update_assigned_inquiry(
        public_id=public_id,
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
