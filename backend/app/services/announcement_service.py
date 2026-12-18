"""Service layer for public announcements retrieval and admin publishing."""

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.security import ensure_utc, utcnow
from app.models.announcement import Announcement
from app.models.audit import AuditOutcome
from app.models.user import User
from app.repositories.announcement_repo import AnnouncementRepository
from app.repositories.audit_repo import AuditRepository
from app.schemas.announcements import (
    AnnouncementCreateRequest,
    AnnouncementListResponse,
    AnnouncementResponse,
)


def _to_announcement_response(row: Announcement) -> AnnouncementResponse:
    return AnnouncementResponse(
        id=row.public_id,
        title=row.title,
        body=row.body,
        published_at_utc=ensure_utc(row.published_at_utc),
    )


class AnnouncementService:
    def __init__(self, session: Session) -> None:
        self.session = session
        self.repo = AnnouncementRepository(session)
        self.audits = AuditRepository(session)

    def list_public_announcements(self) -> AnnouncementListResponse:
        rows = self.repo.list_published()
        return AnnouncementListResponse(
            announcements=[_to_announcement_response(row) for row in rows]
        )

    def create_announcement(
        self,
        *,
        payload: AnnouncementCreateRequest,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> AnnouncementResponse:
        now = utcnow()
        row = self.repo.create(
            title=payload.title,
            body=payload.body,
            published_at_utc=now,
            created_by_user_id=actor.id,
        )
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.announcements.created",
            resource_type="announcement",
            resource_public_id=row.public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Published announcement '{row.title[:100]}'.",
        )
        return _to_announcement_response(row)

    def delete_announcement(
        self,
        *,
        announcement_id: str,
        actor: User,
        request_id: str | None,
        client_ip_hash: str | None,
    ) -> None:
        row = self.repo.get_by_public_id(announcement_id)
        if row is None:
            raise NotFoundError("Announcement not found.")
        public_id = row.public_id
        title_preview = row.title[:100]
        self.repo.delete(row)
        self.audits.record(
            actor_user_id=actor.id,
            event_type="admin.announcements.deleted",
            resource_type="announcement",
            resource_public_id=public_id,
            request_id=request_id,
            client_ip_hash=client_ip_hash,
            outcome=AuditOutcome.SUCCESS,
            detail=f"Deleted announcement '{title_preview}'.",
        )
