"""SQLAlchemy DeclarativeBase with deterministic constraint naming and column types."""

from datetime import datetime

from sqlalchemy import BigInteger, DateTime, Integer, MetaData
from sqlalchemy.dialects.mysql import BIGINT as MYSQL_BIGINT
from sqlalchemy.dialects.mysql import DATETIME as MYSQL_DATETIME
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.security import utcnow

NAMING_CONVENTION = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

# Portable unsigned BIGINT in MySQL, INTEGER PRIMARY KEY in SQLite for unit tests.
PKInt = (
    BigInteger()
    .with_variant(MYSQL_BIGINT(unsigned=True), "mysql")
    .with_variant(Integer(), "sqlite")
)

# Microsecond-precision UTC DATETIME in MySQL 8.x.
UTCDatetime = DateTime(timezone=True).with_variant(MYSQL_DATETIME(fsp=6), "mysql")


class Base(DeclarativeBase):
    """Shared declarative base for all ORM models."""

    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class TimestampMixin:
    """UTC creation and update timestamps."""

    created_at_utc: Mapped[datetime] = mapped_column(
        UTCDatetime,
        nullable=False,
        default=utcnow,
    )
    updated_at_utc: Mapped[datetime] = mapped_column(
        UTCDatetime,
        nullable=False,
        default=utcnow,
        onupdate=utcnow,
    )


MYSQL_TABLE_ARGS = {
    "mysql_engine": "InnoDB",
    "mysql_charset": "utf8mb4",
    "mysql_collate": "utf8mb4_unicode_ci",
}
