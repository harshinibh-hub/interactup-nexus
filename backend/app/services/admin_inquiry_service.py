"""Private staff inquiry triage and audit log services with RBAC checks."""

import math

from sqlalchemy.orm import Session

from app.core.exceptions import (
    AuthorizationError,
    NotFoundError,
    ValidationFailedError,
)
from app.core.security import utcnow
from app.models.audit import AuditOutcome, InquiryStatusHistory
from app.models.inquiry import Inquiry, InquiryStatus
from app.models.user import User, UserRole
from app.repositories.audit_repo import AuditRepository
from app.repositories.inquiry_repo import InquiryRepository
from app.repositories.user_repo import UserRepository
from app.schemas.admin import (
    AdminInquiryDetailResponse,
    AdminInquirySummaryResponse,
    ImmersionDetailAdminResponse,
    InquiryFilterParams,
    InquiryStatusHistoryResponse,
    InquiryUpdateRequest,
    PaginatedAuditLogsResponse,
    PaginatedInquiriesResponse,
    ProjectDetailAdminResponse,
    SecurityAuditLogResponse,
)
from app.schemas.common import PaginationMeta


def to_inquiry_summary(row: Inquiry) -> AdminInquirySummaryResponse:
    return AdminInquirySummaryResponse(
        public_id=row.public_id,
        reference_code=row.reference_code,
        inquiry_type=row.inquiry_type,
        audience_role=row.audience_role,
        full_name=row.full_name,
        email=row.email,
        organization_name=row.organization_name,
        subject=row.subject,
        status=row.status,
        source_section=row.source_section,
        assigned_to_user_public_id=(
            row.assigned_to_user.public_id if row.assigned_to_user else None
        ),
        assigned_to_user_name=(
            row.assigned_to_user.full_name if row.assigned_to_user else None
        ),
        assigned_to_user_email=(
            row.assigned_to_user.email if row.assigned_to_user else None
        ),
        created_at_utc=row.created_at_utc,
        updated_at_utc=row.updated_at_utc,
    )


def to_inquiry_detail(row: Inquiry) -> AdminInquiryDetailResponse:
    immersion_detail = (
        ImmersionDetailAdminResponse.model_validate(row.immersion_detail)
        if row.immersion_detail is not None
        else None
    )
    project_detail = (
        ProjectDetailAdminResponse(
            track_slug=row.project_detail.track.slug if row.project_detail.track else None,
            track_title=row.project_detail.track.title if row.project_detail.track else None,
            organization_type=row.project_detail.organization_type,
            target_locations=row.project_detail.target_locations,
            estimated_timeline=row.project_detail.estimated_timeline,
        )
        if row.project_detail is not None
        else None
    )
    history = [
        InquiryStatusHistoryResponse(
            previous_status=entry.previous_status,
            new_status=entry.new_status,
            internal_note=entry.internal_note,
            changed_by_email=entry.changed_by_user.email if entry.changed_by_user else None,
            created_at_utc=entry.created_at_utc,
        )
        for entry in row.status_history
    ]
    return AdminInquiryDetailResponse(
        public_id=row.public_id,
        reference_code=row.reference_code,
        inquiry_type=row.inquiry_type,
        audience_role=row.audience_role,
        full_name=row.full_name,
        email=row.email,
        organization_name=row.organization_name,
        subject=row.subject,
        status=row.status,
        source_section=row.source_section,
        assigned_to_user_public_id=(
            row.assigned_to_user.public_id if row.assigned_to_user else None
        ),
        assigned_to_user_name=(
            row.assigned_to_user.full_name if row.assigned_to_user else None
        ),
        assigned_to_user_email=(
            row.assigned_to_user.email if row.assigned_to_user else None
        ),
        created_at_utc=row.created_at_utc,
        updated_at_utc=row.updated_at_utc,
        phone=row.phone,
        city=row.city,
        message=row.message,
        initiative_slug=row.initiative.slug if row.initiative else None,
        initiative_name=row.initiative.name if row.initiative else None,
        consent_accepted=row.consent_accepted,
        immersion_detail=immersion_detail,
        project_detail=project_detail,
        status_history=history,
    )


class AdminInquiryService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.inquiries = InquiryRepository(session)
        self.users = UserRepository(session)
        self.audits = AuditRepository(session)

    def list_inquiries(
        self,
        *,
        query: InquiryFilterParams,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> PaginatedInquiriesResponse:
        rows, total_items = self.inquiries.list_paginated(
            status=query.status,
            inquiry_type=query.inquiry_type,
            search=query.search,
            page=query.page,
            page_size=query.page_size,
            sort_by=query.sort_by,
            sort_order=query.sort_order,
        )
        total_pages = max(1, math.ceil(total_items / query.page_size)) if total_items else 0
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.inquiries.list",
            resource_type="inquiry",
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Listed page {query.page} ({len(rows)} rows).",
        )
        return PaginatedInquiriesResponse(
            items=[to_inquiry_summary(row) for row in rows],
            pagination=PaginationMeta(
                page=query.page,
                page_size=query.page_size,
                total_items=total_items,
                total_pages=total_pages,
            ),
        )

    def get_inquiry_detail(
        self,
        *,
        public_id: str,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminInquiryDetailResponse:
        inquiry = self.inquiries.get_by_public_id(public_id)
        if inquiry is None:
            raise NotFoundError("Inquiry record was not found.")
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.inquiries.read",
            resource_type="inquiry",
            resource_public_id=inquiry.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Viewed inquiry {inquiry.reference_code}.",
        )
        return to_inquiry_detail(inquiry)

    def update_inquiry(
        self,
        *,
        public_id: str,
        payload: InquiryUpdateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminInquiryDetailResponse:
        if not payload.model_fields_set:
            raise ValidationFailedError("At least one field must be provided for update.")

        inquiry = self.inquiries.get_by_public_id(public_id)
        if inquiry is None:
            if actor.role != UserRole.ADMIN:
                raise AuthorizationError("Administrator privileges required.")
            raise NotFoundError("Inquiry record was not found.")

        if payload.status == InquiryStatus.ARCHIVED and actor.role != UserRole.ADMIN:
            self.audits.record(
                actor_user_id=actor.id,
                event_type="admin.inquiries.archive_denied",
                resource_type="inquiry",
                resource_public_id=inquiry.public_id,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Coordinator attempted to archive inquiry.",
            )
            self.session.commit()
            raise AuthorizationError("Only administrators can archive inquiries.")

        if (
            "assigned_to_user_public_id" in payload.model_fields_set
            and actor.role != UserRole.ADMIN
        ):
            self.audits.record(
                actor_user_id=actor.id,
                event_type="admin.inquiries.assign_denied",
                resource_type="inquiry",
                resource_public_id=inquiry.public_id,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Coordinator attempted to assign inquiry.",
            )
            self.session.commit()
            raise AuthorizationError("Only administrators can reassign inquiries.")

        if actor.role != UserRole.ADMIN:
            self.audits.record(
                actor_user_id=actor.id,
                event_type="auth.rbac.denied",
                resource_type="admin_endpoint",
                resource_public_id=inquiry.public_id,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Non-admin attempted admin inquiry update.",
            )
            self.session.commit()
            raise AuthorizationError("Administrator privileges required.")

        previous_status = inquiry.status
        status_changed = False

        if payload.status is not None and payload.status != inquiry.status:
            inquiry.status = payload.status
            status_changed = True

        if "assigned_to_user_public_id" in payload.model_fields_set:
            if payload.assigned_to_user_public_id is None:
                inquiry.assigned_to_user_id = None
                inquiry.assigned_to_user = None
            else:
                assignee = self.users.get_by_public_id(payload.assigned_to_user_public_id)
                if assignee is None or not assignee.is_active:
                    raise NotFoundError("Target staff assignee was not found or is inactive.")
                inquiry.assigned_to_user_id = assignee.id
                inquiry.assigned_to_user = assignee

        now = utcnow()
        inquiry.updated_at_utc = now

        if status_changed or payload.internal_note:
            self.inquiries.add_status_history(
                InquiryStatusHistory(
                    inquiry_id=inquiry.id,
                    changed_by_user_id=actor.id,
                    previous_status=previous_status,
                    new_status=inquiry.status,
                    internal_note=payload.internal_note,
                    created_at_utc=now,
                )
            )

        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.inquiries.updated",
            resource_type="inquiry",
            resource_public_id=inquiry.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Updated status to {inquiry.status.value}.",
        )
        self.session.flush()
        self.session.expire(inquiry, ["assigned_to_user", "status_history"])
        refreshed = self.inquiries.get_by_public_id(public_id)
        assert refreshed is not None
        return to_inquiry_detail(refreshed)

    def list_audit_logs(
        self,
        *,
        actor: User,
        event_type: str | None = None,
        outcome: AuditOutcome | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 30,
        request_id: str | None = None,
        client_ip_hash: str | None = None,
    ) -> PaginatedAuditLogsResponse:
        if actor.role != UserRole.ADMIN:
            self.audits.record(
                actor_user_id=actor.id,
                event_type="admin.audit_logs.read_denied",
                resource_type="security_audit_logs",
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Non-admin attempted to read security audit logs.",
            )
            self.session.commit()
            raise AuthorizationError("Administrator privileges required.")

        rows, total_items = self.audits.list_paginated(
            event_type=event_type,
            outcome=outcome,
            search=search,
            page=page,
            page_size=page_size,
        )
        total_pages = max(1, math.ceil(total_items / page_size)) if total_items else 0
        return PaginatedAuditLogsResponse(
            items=[
                SecurityAuditLogResponse(
                    id=row.id,
                    actor_user_public_id=(
                        row.actor_user.public_id if row.actor_user else None
                    ),
                    actor_email=(row.actor_user.email if row.actor_user else None),
                    actor_full_name=(
                        row.actor_user.full_name if row.actor_user else None
                    ),
                    event_type=row.event_type,
                    resource_type=row.resource_type,
                    resource_public_id=row.resource_public_id,
                    request_id=row.request_id,
                    outcome=row.outcome,
                    detail=row.detail,
                    created_at_utc=row.created_at_utc,
                )
                for row in rows
            ],
            pagination=PaginationMeta(
                page=page,
                page_size=page_size,
                total_items=total_items,
                total_pages=total_pages,
            ),
        )
