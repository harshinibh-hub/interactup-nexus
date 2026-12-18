"""Repository for reading, creating, and deleting announcements."""

from datetime import datetime

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models.announcement import Announcement


class AnnouncementRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_published(self) -> list[Announcement]:
        stmt = select(Announcement).order_by(
            desc(Announcement.published_at_utc),
            desc(Announcement.id),
        )
        return list(self.session.execute(stmt).scalars().all())

    def get_by_public_id(self, public_id: str) -> Announcement | None:
        stmt = select(Announcement).where(Announcement.public_id == public_id.strip())
        return self.session.execute(stmt).scalar_one_or_none()

    def create(
        self,
        *,
        title: str,
        body: str,
        published_at_utc: datetime,
        created_by_user_id: int | None,
    ) -> Announcement:
        row = Announcement(
            title=title,
            body=body,
            published_at_utc=published_at_utc,
            created_by_user_id=created_by_user_id,
        )
        self.session.add(row)
        self.session.flush()
        return row

    def delete(self, row: Announcement) -> None:
        self.session.delete(row)
        self.session.flush()
