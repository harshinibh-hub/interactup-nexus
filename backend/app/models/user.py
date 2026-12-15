"""Staff user accounts and hashed refresh token sessions."""

from datetime import datetime
import enum
import uuid

from sqlalchemy import Boolean, Enum, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.security import utcnow
from app.db.base import MYSQL_TABLE_ARGS, Base, PKInt, TimestampMixin, UTCDatetime


class UserRole(str, enum.Enum):
    ADMIN = "admin"
    COORDINATOR = "coordinator"


def _enum_values(enum_cls: type[enum.Enum]) -> list[str]:
    return [member.value for member in enum_cls]


class User(Base, TimestampMixin):
    """Protected staff operator account for private inquiry triage."""

    __tablename__ = "users"
    __table_args__ = (MYSQL_TABLE_ARGS,)

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    public_id: Mapped[str] = mapped_column(
        String(36),
        unique=True,
        nullable=False,
        default=lambda: str(uuid.uuid4()),
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[UserRole] = mapped_column(
        Enum(UserRole, values_callable=_enum_values, name="user_role"),
        nullable=False,
        default=UserRole.COORDINATOR,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    failed_login_attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    locked_until_utc: Mapped[datetime | None] = mapped_column(UTCDatetime, nullable=True)
    last_login_at_utc: Mapped[datetime | None] = mapped_column(UTCDatetime, nullable=True)

    refresh_tokens: Mapped[list["RefreshToken"]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )


class RefreshToken(Base):
    """Hashed opaque refresh tokens supporting single-use rotation and revocation."""

    __tablename__ = "refresh_tokens"
    __table_args__ = (
        Index("ix_refresh_tokens_user_expires", "user_id", "expires_at_utc"),
        MYSQL_TABLE_ARGS,
    )

    id: Mapped[int] = mapped_column(PKInt, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        PKInt,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    expires_at_utc: Mapped[datetime] = mapped_column(UTCDatetime, nullable=False)
    revoked_at_utc: Mapped[datetime | None] = mapped_column(UTCDatetime, nullable=True)
    user_agent: Mapped[str | None] = mapped_column(String(255), nullable=True)
    client_ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at_utc: Mapped[datetime] = mapped_column(
        UTCDatetime,
        nullable=False,
        default=utcnow,
    )

    user: Mapped[User] = relationship(back_populates="refresh_tokens")
