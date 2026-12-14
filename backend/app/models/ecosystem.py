"""Normalized reference tables for ecosystem initiatives and live project tracks."""

import enum

from sqlalchemy import (
    Boolean,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import MYSQL_TABLE_ARGS, Base, PKInt, TimestampMixin


class AudienceTag(str, enum.Enum):
    STUDENT = "student"
    COLLEGE = "college"
    BRAND = "brand"
    PROFESSIONAL = "professional"
    FOUNDER = "founder"


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class EcosystemInitiative(Base, TimestampMixin):
    """Canonical InteractUp initiative directory matching the frontend constellation."""

    __tablename__ = "ecosystem_initiatives"
    __table_args__ = (
        Index("ix_ecosystem_initiatives_pillar_sort", "pillar", "sort_order"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    pillar: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    access_note: Mapped[str] = mapped_column(String(120), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)

    audiences: Mapped[list["InitiativeAudience"]] = relationship(
        back_populates="initiative",
        cascade="all, delete-orphan",
        order_by="InitiativeAudience.id",
    )


class InitiativeAudience(Base):
    """1NF mapping of ecosystem initiatives to target audiences."""

    __tablename__ = "initiative_audiences"
    __table_args__ = (
        UniqueConstraint("initiative_id", "audience", name="uq_initiative_audience"),
        Index("ix_initiative_audiences_audience", "audience"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    initiative_id: Mapped[int] = mapped_column(
        PKInt,
        ForeignKey("ecosystem_initiatives.id", ondelete="CASCADE"),
        nullable=False,
    )
    audience: Mapped[AudienceTag] = mapped_column(
        Enum(AudienceTag, values_callable=_enum_values, name="audience_tag"),
        nullable=False,
    )

    initiative: Mapped[EcosystemInitiative] = relationship(back_populates="audiences")


class LiveProjectTrack(Base, TimestampMixin):
    """Canonical Live Projects execution tracks."""

    __tablename__ = "live_project_tracks"
    __table_args__ = (
        Index("ix_live_project_tracks_sort", "sort_order"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    slug: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    category_tag: Mapped[str] = mapped_column(String(40), nullable=False)
    title: Mapped[str] = mapped_column(String(140), nullable=False)
    summary: Mapped[str] = mapped_column(String(280), nullable=False)
    detail_description: Mapped[str] = mapped_column(Text, nullable=False)
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
