"""Repository for inquiries, subtype details, and triage history."""

from datetime import datetime

from sqlalchemy import asc, desc, func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.audit import InquiryStatusHistory
from app.models.inquiry import Inquiry, InquiryStatus, InquiryType, ProjectInquiryDetail


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class InquiryRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def find_recent_duplicate(
        self, *, fingerprint: str, since_utc: datetime
    ) -> Inquiry | None:
        stmt = (
            select(Inquiry)
            .where(
                Inquiry.submission_fingerprint == fingerprint,
                Inquiry.created_at_utc >= since_utc,
            )
            .order_by(Inquiry.created_at_utc.desc())
            .limit(1)
        )
        return self.session.execute(stmt).scalar_one_or_none()

    def reference_code_exists(self, reference_code: str) -> bool:
        stmt = select(Inquiry.id).where(Inquiry.reference_code == reference_code).limit(1)
        return self.session.execute(stmt).scalar_one_or_none() is not None

    def create(self, inquiry: Inquiry) -> Inquiry:
        self.session.add(inquiry)
        self.session.flush()
        return inquiry

    def get_by_public_id(self, public_id: str) -> Inquiry | None:
        stmt = (
            select(Inquiry)
            .options(
                joinedload(Inquiry.initiative),
                joinedload(Inquiry.assigned_to_user),
                joinedload(Inquiry.immersion_detail),
                joinedload(Inquiry.project_detail).joinedload(ProjectInquiryDetail.track),
                selectinload(Inquiry.status_history).joinedload(
                    InquiryStatusHistory.changed_by_user
                ),
            )
            .where(Inquiry.public_id == public_id.strip())
        )
        return self.session.execute(stmt).scalar_one_or_none()

    def list_paginated(
        self,
        *,
        status: InquiryStatus | None = None,
        inquiry_type: InquiryType | None = None,
        search: str | None = None,
        assigned_to_user_id: int | None = None,
        exclude_archived: bool = False,
        page: int = 1,
        page_size: int = 20,
        sort_by: str = "created_at_utc",
        sort_order: str = "desc",
    ) -> tuple[list[Inquiry], int]:
        filters = []
        if assigned_to_user_id is not None:
            filters.append(Inquiry.assigned_to_user_id == assigned_to_user_id)
        if exclude_archived:
            filters.append(Inquiry.status != InquiryStatus.ARCHIVED)
        if status is not None:
            filters.append(Inquiry.status == status)
        if inquiry_type is not None:
            filters.append(Inquiry.inquiry_type == inquiry_type)
        if search:
            escaped = f"%{_escape_like(search.strip())}%"
            filters.append(
                or_(
                    Inquiry.reference_code.ilike(escaped, escape="\\"),
                    Inquiry.full_name.ilike(escaped, escape="\\"),
                    Inquiry.email.ilike(escaped, escape="\\"),
                    Inquiry.organization_name.ilike(escaped, escape="\\"),
                    Inquiry.subject.ilike(escaped, escape="\\"),
                )
            )

        count_stmt = select(func.count(Inquiry.id))
        if filters:
            count_stmt = count_stmt.where(*filters)
        total_items = int(self.session.execute(count_stmt).scalar_one())

        sort_column_map = {
            "created_at_utc": Inquiry.created_at_utc,
            "updated_at_utc": Inquiry.updated_at_utc,
            "status": Inquiry.status,
        }
        sort_col = sort_column_map.get(sort_by, Inquiry.created_at_utc)
        order_expr = asc(sort_col) if sort_order == "asc" else desc(sort_col)

        stmt = (
            select(Inquiry)
            .options(joinedload(Inquiry.assigned_to_user))
            .where(*filters)
            .order_by(order_expr, desc(Inquiry.id))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list(self.session.execute(stmt).scalars().all())
        return items, total_items

    def get_status_counts(
        self, *, assigned_to_user_id: int | None = None
    ) -> dict[str, int]:
        stmt = select(Inquiry.status, func.count(Inquiry.id))
        if assigned_to_user_id is not None:
            stmt = stmt.where(Inquiry.assigned_to_user_id == assigned_to_user_id)
        stmt = stmt.group_by(Inquiry.status)
        counts = {s.value: 0 for s in InquiryStatus}
        for row_status, count in self.session.execute(stmt).all():
            key = row_status.value if isinstance(row_status, InquiryStatus) else str(row_status)
            counts[key] = int(count)
        return counts

    def list_recent(
        self, *, limit: int = 6, assigned_to_user_id: int | None = None
    ) -> list[Inquiry]:
        stmt = select(Inquiry).options(joinedload(Inquiry.assigned_to_user))
        if assigned_to_user_id is not None:
            stmt = stmt.where(Inquiry.assigned_to_user_id == assigned_to_user_id)
        stmt = stmt.order_by(desc(Inquiry.created_at_utc), desc(Inquiry.id)).limit(limit)
        return list(self.session.execute(stmt).scalars().all())

    def add_status_history(self, entry: InquiryStatusHistory) -> InquiryStatusHistory:
        self.session.add(entry)
        self.session.flush()
        return entry
