"""Audit trail models for inquiry status transitions and security events."""

from datetime import datetime
import enum

from sqlalchemy import Enum, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.security import utcnow
from app.db.base import MYSQL_TABLE_ARGS, Base, PKInt, UTCDatetime
from app.models.inquiry import InquiryStatus


class AuditOutcome(str, enum.Enum):
    SUCCESS = "success"
    DENIED = "denied"
    FAILURE = "failure"


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class InquiryStatusHistory(Base):
    """Immutable log of inquiry triage state transitions."""

    __tablename__ = "inquiry_status_history"
    __table_args__ = (
        Index("ix_inquiry_history_inquiry_created", "inquiry_id", "created_at_utc"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    inquiry_id: Mapped[int] = mapped_column(
        PKInt,
        ForeignKey("inquiries.id", ondelete="CASCADE"),
        nullable=False,
    )
    changed_by_user_id: Mapped[int | None] = mapped_column(
        PKInt,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    previous_status: Mapped[InquiryStatus | None] = mapped_column(
        Enum(InquiryStatus, values_callable=_enum_values, name="inquiry_status"),
        nullable=True,
    )
    new_status: Mapped[InquiryStatus] = mapped_column(
        Enum(InquiryStatus, values_callable=_enum_values, name="inquiry_status"),
        nullable=False,
    )
    internal_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at_utc: Mapped[datetime] = mapped_column(
        UTCDatetime,
        nullable=False,
        default=utcnow,
    )

    inquiry = relationship("Inquiry", back_populates="status_history")
    changed_by_user = relationship("User")


class SecurityAuditLog(Base):
    """Append-only security & operational event log (never stores secrets or PII bodies)."""

    __tablename__ = "security_audit_logs"
    __table_args__ = (
        Index("ix_security_audit_event_created", "event_type", "created_at_utc"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    actor_user_id: Mapped[int | None] = mapped_column(
        PKInt,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    resource_type: Mapped[str | None] = mapped_column(String(64), nullable=True)
    resource_public_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    request_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    client_ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    outcome: Mapped[AuditOutcome] = mapped_column(
        Enum(AuditOutcome, values_callable=_enum_values, name="audit_outcome"),
        nullable=False,
    )
    detail: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at_utc: Mapped[datetime] = mapped_column(
        UTCDatetime,
        nullable=False,
        default=utcnow,
    )

    actor_user = relationship("User")
