"""Normalized inquiry supertype and subtype ORM models."""

from decimal import Decimal
import enum
import uuid

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Enum,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import MYSQL_TABLE_ARGS, Base, PKInt, TimestampMixin


class InquiryType(str, enum.Enum):
    GENERAL = "general"
    INITIATIVE = "initiative"
    BRAND_COLLABORATION = "brand_collaboration"
    LIVE_PROJECT = "live_project"
    IMMERSION = "immersion"


class AudienceRole(str, enum.Enum):
    STUDENT = "student"
    COLLEGE = "college"
    BRAND = "brand"
    PROFESSIONAL = "professional"
    FOUNDER = "founder"
    OTHER = "other"


class InquiryStatus(str, enum.Enum):
    NEW = "new"
    IN_REVIEW = "in_review"
    CONTACTED = "contacted"
    QUALIFIED = "qualified"
    CLOSED = "closed"
    ARCHIVED = "archived"


class OrganizationType(str, enum.Enum):
    BRAND = "brand"
    CORPORATE = "corporate"
    STARTUP = "startup"
    AGENCY = "agency"
    INSTITUTION = "institution"
    OTHER = "other"


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class Inquiry(Base, TimestampMixin):
    """Core persistent public inquiry record."""

    __tablename__ = "inquiries"
    __table_args__ = (
        Index("ix_inquiries_status_created", "status", "created_at_utc"),
        Index("ix_inquiries_type_created", "inquiry_type", "created_at_utc"),
        Index("ix_inquiries_email_created", "email", "created_at_utc"),
        Index("ix_inquiries_fingerprint_created", "submission_fingerprint", "created_at_utc"),
        Index("ix_inquiries_assigned_status", "assigned_to_user_id", "status"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    public_id: Mapped[str] = mapped_column(
        String(36),
        unique=True,
        nullable=False,
        default=lambda: str(uuid.uuid4()),
    )
    reference_code: Mapped[str] = mapped_column(String(24), unique=True, nullable=False)
    inquiry_type: Mapped[InquiryType] = mapped_column(
        Enum(InquiryType, values_callable=_enum_values, name="inquiry_type"),
        nullable=False,
    )
    audience_role: Mapped[AudienceRole] = mapped_column(
        Enum(AudienceRole, values_callable=_enum_values, name="audience_role"),
        nullable=False,
        default=AudienceRole.STUDENT,
    )
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=False)
    phone: Mapped[str] = mapped_column(String(24), nullable=True)
    organization_name: Mapped[str] = mapped_column(String(160), nullable=True)
    city: Mapped[str] = mapped_column(String(100), nullable=True)
    subject: Mapped[str] = mapped_column(String(180), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    initiative_id: Mapped[int | None] = mapped_column(
        PKInt,
        ForeignKey("ecosystem_initiatives.id", ondelete="RESTRICT"),
        nullable=True,
    )
    status: Mapped[InquiryStatus] = mapped_column(
        Enum(InquiryStatus, values_callable=_enum_values, name="inquiry_status"),
        nullable=False,
        default=InquiryStatus.NEW,
    )
    assigned_to_user_id: Mapped[int | None] = mapped_column(
        PKInt,
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    source_section: Mapped[str] = mapped_column(
        String(64),
        nullable=False,
        default="contact",
    )
    consent_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    submission_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    client_ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)

    initiative = relationship("EcosystemInitiative")
    assigned_to_user = relationship("User")
    immersion_detail: Mapped["ImmersionInquiryDetail | None"] = relationship(
        back_populates="inquiry",
        uselist=False,
        cascade="all, delete-orphan",
    )
    project_detail: Mapped["ProjectInquiryDetail | None"] = relationship(
        back_populates="inquiry",
        uselist=False,
        cascade="all, delete-orphan",
    )
    status_history = relationship(
        "InquiryStatusHistory",
        back_populates="inquiry",
        cascade="all, delete-orphan",
        order_by="InquiryStatusHistory.created_at_utc",
    )


class ImmersionInquiryDetail(Base):
    """1-to-1 institutional cohort parameters for University Immersion inquiries."""

    __tablename__ = "immersion_inquiry_details"
    __table_args__ = (
        CheckConstraint("cohort_students >= 20 AND cohort_students <= 200", name="cohort_students_range"),
        CheckConstraint("programme_days >= 2 AND programme_days <= 7", name="programme_days_range"),
        MYSQL_TABLE_ARGS,
    )

    inquiry_id: Mapped[int] = mapped_column(
        PKInt,
        ForeignKey("inquiries.id", ondelete="CASCADE"),
        primary_key=True,
    )
    institution_name: Mapped[str] = mapped_column(String(160), nullable=False)
    cohort_students: Mapped[int] = mapped_column(Integer, nullable=False)
    programme_days: Mapped[int] = mapped_column(Integer, nullable=False)
    rate_per_student_day_inr: Mapped[Decimal] = mapped_column(
        Numeric(10, 2),
        nullable=False,
        default=Decimal("500.00"),
    )
    indicative_estimate_inr: Mapped[Decimal] = mapped_column(
        Numeric(12, 2),
        nullable=False,
    )
    preferred_start_month: Mapped[str | None] = mapped_column(String(32), nullable=True)

    inquiry: Mapped[Inquiry] = relationship(back_populates="immersion_detail")


class ProjectInquiryDetail(Base):
    """1-to-1 details for Live Project or Brand Collaboration inquiries."""

    __tablename__ = "project_inquiry_details"
    __table_args__ = (MYSQL_TABLE_ARGS,)

    inquiry_id: Mapped[int] = mapped_column(
        PKInt,
        ForeignKey("inquiries.id", ondelete="CASCADE"),
        primary_key=True,
    )
    track_id: Mapped[int | None] = mapped_column(
        PKInt,
        ForeignKey("live_project_tracks.id", ondelete="RESTRICT"),
        nullable=True,
    )
    organization_type: Mapped[OrganizationType] = mapped_column(
        Enum(OrganizationType, values_callable=_enum_values, name="organization_type"),
        nullable=False,
        default=OrganizationType.BRAND,
    )
    target_locations: Mapped[str | None] = mapped_column(String(200), nullable=True)
    estimated_timeline: Mapped[str | None] = mapped_column(String(120), nullable=True)

    inquiry: Mapped[Inquiry] = relationship(back_populates="project_detail")
    track = relationship("LiveProjectTrack")
