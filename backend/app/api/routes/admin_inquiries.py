"""Private staff inquiry management and security audit routes."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, Request
from sqlalchemy.orm import Session

from app.api.dependencies.auth import (
    get_client_ip_hash,
    get_current_staff_user,
    require_admin_user,
)
from app.api.dependencies.database import get_db
from app.models.audit import AuditOutcome
from app.models.inquiry import InquiryStatus, InquiryType
from app.models.user import User
from app.schemas.admin import (
    AdminInquiryDetailResponse,
    InquiryFilterParams,
    InquiryUpdateRequest,
    PaginatedAuditLogsResponse,
    PaginatedInquiriesResponse,
)
from app.services.admin_inquiry_service import AdminInquiryService

router = APIRouter(prefix="/admin", tags=["Private Operations"])


@router.get(
    "/inquiries",
    response_model=PaginatedInquiriesResponse,
    summary="List, filter, and paginate submitted inquiries (admin only)",
)
def list_inquiries(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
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
    return AdminInquiryService(db).list_inquiries(
        query=filters,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.get(
    "/inquiries/{public_id}",
    response_model=AdminInquiryDetailResponse,
    summary="Retrieve full details and triage history for one inquiry (admin only)",
)
def get_inquiry_detail(
    request: Request,
    public_id: Annotated[str, Path(min_length=32, max_length=36)],
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminInquiryDetailResponse:
    return AdminInquiryService(db).get_inquiry_detail(
        public_id=public_id,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.patch(
    "/inquiries/{public_id}",
    response_model=AdminInquiryDetailResponse,
    summary="Update inquiry status, note, or assignee (RBAC enforced)",
)
def update_inquiry(
    request: Request,
    public_id: Annotated[str, Path(min_length=32, max_length=36)],
    payload: InquiryUpdateRequest,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(get_current_staff_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
) -> AdminInquiryDetailResponse:
    return AdminInquiryService(db).update_inquiry(
        public_id=public_id,
        payload=payload,
        actor=actor,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )


@router.get(
    "/audit-logs",
    response_model=PaginatedAuditLogsResponse,
    summary="List security and triage audit events (admin only)",
)
def list_audit_logs(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    actor: Annotated[User, Depends(require_admin_user)],
    client_ip_hash: Annotated[str | None, Depends(get_client_ip_hash)],
    event_type: Annotated[str | None, Query(max_length=64)] = None,
    outcome: Annotated[AuditOutcome | None, Query()] = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    page: Annotated[int, Query(ge=1, le=10000)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 30,
) -> PaginatedAuditLogsResponse:
    return AdminInquiryService(db).list_audit_logs(
        actor=actor,
        event_type=event_type,
        outcome=outcome,
        search=search,
        page=page,
        page_size=page_size,
        request_id=getattr(request.state, "request_id", None),
        client_ip_hash=client_ip_hash,
    )
