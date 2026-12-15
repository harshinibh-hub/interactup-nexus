"""Restricted Team Dashboard service scoped strictly to assigned inquiries."""

import math

from sqlalchemy.orm import Session

from app.core.exceptions import (
    AuthorizationError,
    NotFoundError,
    ValidationFailedError,
)
from app.core.permissions import get_permissions_for_role
from app.core.security import utcnow
from app.models.audit import AuditOutcome, InquiryStatusHistory
from app.models.inquiry import Inquiry, InquiryStatus
from app.models.user import User
from app.repositories.audit_repo import AuditRepository
from app.repositories.inquiry_repo import InquiryRepository
from app.schemas.admin import (
    AdminInquiryDetailResponse,
    InquiryFilterParams,
    PaginatedInquiriesResponse,
)
from app.schemas.common import PaginationMeta
from app.schemas.management import TeamInquiryUpdateRequest, TeamOverviewResponse
from app.services.admin_inquiry_service import to_inquiry_detail, to_inquiry_summary


class TeamService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.inquiries = InquiryRepository(session)
        self.audits = AuditRepository(session)

    def _assert_inquiry_accessible(
        self,
        *,
        inquiry: Inquiry,
        actor: User,
        action: str,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> None:
        if inquiry.assigned_to_user_id != actor.id:
            self.audits.record(
                actor_user_id=actor.id,
                event_type=f"team.inquiries.{action}_denied",
                resource_type="inquiry",
                resource_public_id=inquiry.public_id,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Team member attempted to access unassigned or another member's inquiry.",
            )
            self.session.commit()
            raise AuthorizationError(
                "You do not have permission to access this inquiry record."
            )

    def get_overview(self, *, actor: User) -> TeamOverviewResponse:
        status_counts = self.inquiries.get_status_counts(assigned_to_user_id=actor.id)
        # Exclude archived from team active summary counts unless specifically resolved
        assigned_new = status_counts.get(InquiryStatus.NEW.value, 0)
        assigned_in_progress = (
            status_counts.get(InquiryStatus.IN_REVIEW.value, 0)
            + status_counts.get(InquiryStatus.CONTACTED.value, 0)
            + status_counts.get(InquiryStatus.QUALIFIED.value, 0)
        )
        assigned_resolved = status_counts.get(InquiryStatus.CLOSED.value, 0)
        assigned_total = assigned_new + assigned_in_progress + assigned_resolved
        recent = self.inquiries.list_recent(limit=5, assigned_to_user_id=actor.id)

        return TeamOverviewResponse(
            assigned_total=assigned_total,
            assigned_new=assigned_new,
            assigned_in_progress=assigned_in_progress,
            assigned_resolved=assigned_resolved,
            status_breakdown={
                k: v
                for k, v in status_counts.items()
                if k != InquiryStatus.ARCHIVED.value
            },
            recent_assigned_inquiries=[
                to_inquiry_summary(row)
                for row in recent
                if row.status != InquiryStatus.ARCHIVED
            ],
            permissions=get_permissions_for_role(actor.role),
        )

    def list_assigned_inquiries(
        self,
        *,
        query: InquiryFilterParams,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> PaginatedInquiriesResponse:
        if query.status == InquiryStatus.ARCHIVED:
            raise AuthorizationError("Archived inquiries are restricted to administrators.")

        rows, total_items = self.inquiries.list_paginated(
            status=query.status,
            inquiry_type=query.inquiry_type,
            search=query.search,
            assigned_to_user_id=actor.id,
            exclude_archived=True,
            page=query.page,
            page_size=query.page_size,
            sort_by=query.sort_by,
            sort_order=query.sort_order,
        )
        total_pages = max(1, math.ceil(total_items / query.page_size)) if total_items else 0
        self.audits.record(
            actor_user_id=actor.id,
            event_type="team.inquiries.list",
            resource_type="inquiry",
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Listed assigned inquiries page {query.page} ({len(rows)} rows).",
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

    def get_assigned_inquiry_detail(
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

        self._assert_inquiry_accessible(
            inquiry=inquiry,
            actor=actor,
            action="read",
            request_id=request_id,
            client_ip_hash=client_ip_hash,
        )
        if inquiry.status == InquiryStatus.ARCHIVED:
            raise AuthorizationError("Archived inquiries are restricted to administrators.")

        self.audits.record(
            actor_user_id=actor.id,
            event_type="team.inquiries.read",
            resource_type="inquiry",
            resource_public_id=inquiry.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Viewed assigned inquiry {inquiry.reference_code}.",
        )
        return to_inquiry_detail(inquiry)

    def update_assigned_inquiry(
        self,
        *,
        public_id: str,
        payload: TeamInquiryUpdateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AdminInquiryDetailResponse:
        if not payload.model_fields_set:
            raise ValidationFailedError("At least one field must be provided for update.")

        inquiry = self.inquiries.get_by_public_id(public_id)
        if inquiry is None:
            raise NotFoundError("Inquiry record was not found.")

        self._assert_inquiry_accessible(
            inquiry=inquiry,
            actor=actor,
            action="update",
            request_id=request_id,
            client_ip_hash=client_ip_hash,
        )

        if payload.status == InquiryStatus.ARCHIVED:
            self.audits.record(
                actor_user_id=actor.id,
                event_type="team.inquiries.archive_denied",
                resource_type="inquiry",
                resource_public_id=inquiry.public_id,
                request_id=request_id,
                client_ip_hash=client_ip_hash,
                outcome=AuditOutcome.DENIED,
                detail="Team member attempted to archive inquiry.",
            )
            self.session.commit()
            raise AuthorizationError("Only administrators can archive inquiries.")

        previous_status = inquiry.status
        status_changed = False

        if payload.status is not None and payload.status != inquiry.status:
            inquiry.status = payload.status
            status_changed = True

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
            event_type="team.inquiries.updated",
            resource_type="inquiry",
            resource_public_id=inquiry.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Team member updated inquiry status to {inquiry.status.value}.",
        )
        self.session.flush()
        self.session.expire(inquiry, ["assigned_to_user", "status_history"])
        refreshed = self.inquiries.get_by_public_id(public_id)
        assert refreshed is not None
        return to_inquiry_detail(refreshed)
