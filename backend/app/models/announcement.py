"""Public announcements ORM model."""

from datetime import datetime
import uuid

from sqlalchemy import ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.security import utcnow
from app.db.base import MYSQL_TABLE_ARGS, Base, PKInt, TimestampMixin, UTCDatetime


class Announcement(Base, TimestampMixin):
    """Official InteractUp announcement displayed publicly and managed by admins."""

    __tablename__ = "announcements"
    __table_args__ = (
        Index("ix_announcements_published_at", "published_at_utc"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    public_id: Mapped[str] = mapped_column(
        String(36),
        unique=True,
        nullable=False,
        default=lambda: str(uuid.uuid4()),
    )
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    published_at_utc: Mapped[datetime] = mapped_column(
        UTCDatetime,
        nullable=False,
        default=utcnow,
    )
    created_by_user_id: Mapped[int | None] = mapped_column(
        PKInt,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )

    created_by_user = relationship("User")
