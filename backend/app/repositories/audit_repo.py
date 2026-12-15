"""Repository for append-only security audit logs."""

from sqlalchemy import desc, func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.audit import AuditOutcome, SecurityAuditLog


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class AuditRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def record(
        self,
        *,
        actor_user_id: int | None,
        event_type: str,
        outcome: AuditOutcome,
        resource_type: str | None = None,
        resource_public_id: str | None = None,
        request_id: str | None = None,
        client_ip_hash: str | None = None,
        detail: str | None = None,
    ) -> SecurityAuditLog:
        entry = SecurityAuditLog(
            actor_user_id=actor_user_id,
            event_type=event_type[:64],
            resource_type=resource_type[:64] if resource_type else None,
            resource_public_id=resource_public_id[:64] if resource_public_id else None,
            request_id=request_id[:64] if request_id else None,
            client_ip_hash=client_ip_hash,
            outcome=outcome,
            detail=detail[:255] if detail else None,
        )
        self.session.add(entry)
        self.session.flush()
        return entry

    def list_paginated(
        self,
        *,
        event_type: str | None = None,
        outcome: AuditOutcome | None = None,
        search: str | None = None,
        page: int = 1,
        page_size: int = 30,
    ) -> tuple[list[SecurityAuditLog], int]:
        filters = []
        if event_type:
            filters.append(SecurityAuditLog.event_type == event_type.strip())
        if outcome is not None:
            filters.append(SecurityAuditLog.outcome == outcome)
        if search:
            escaped = f"%{_escape_like(search.strip())}%"
            filters.append(
                or_(
                    SecurityAuditLog.event_type.ilike(escaped, escape="\\"),
                    SecurityAuditLog.resource_type.ilike(escaped, escape="\\"),
                    SecurityAuditLog.resource_public_id.ilike(escaped, escape="\\"),
                    SecurityAuditLog.detail.ilike(escaped, escape="\\"),
                    SecurityAuditLog.request_id.ilike(escaped, escape="\\"),
                )
            )

        count_stmt = select(func.count(SecurityAuditLog.id))
        if filters:
            count_stmt = count_stmt.where(*filters)
        total_items = int(self.session.execute(count_stmt).scalar_one())

        stmt = (
            select(SecurityAuditLog)
            .options(joinedload(SecurityAuditLog.actor_user))
            .where(*filters)
            .order_by(desc(SecurityAuditLog.created_at_utc), desc(SecurityAuditLog.id))
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        items = list(self.session.execute(stmt).scalars().all())
        return items, total_items
