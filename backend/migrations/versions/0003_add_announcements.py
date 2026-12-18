"""Add announcements table for public updates and admin publishing.

Revision ID: 0003_add_announcements
Revises: 0002_triage_and_audit
Create Date: 2026-12-17 12:00:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision: str = "0003_add_announcements"
down_revision: Union[str, Sequence[str], None] = "0002_triage_and_audit"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _pk_int() -> sa.types.TypeEngine:
    return (
        sa.BigInteger()
        .with_variant(mysql.BIGINT(unsigned=True), "mysql")
        .with_variant(sa.Integer(), "sqlite")
    )


def _utc_dt() -> sa.types.TypeEngine:
    return sa.DateTime(timezone=True).with_variant(mysql.DATETIME(fsp=6), "mysql")


def upgrade() -> None:
    op.create_table(
        "announcements",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("public_id", sa.String(length=36), nullable=False),
        sa.Column("title", sa.String(length=120), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("published_at_utc", _utc_dt(), nullable=False),
        sa.Column("created_by_user_id", _pk_int(), nullable=True),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.Column("updated_at_utc", _utc_dt(), nullable=False),
        sa.ForeignKeyConstraint(
            ["created_by_user_id"],
            ["users.id"],
            name=op.f("fk_announcements_created_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_announcements")),
        sa.UniqueConstraint("public_id", name=op.f("uq_announcements_public_id")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_announcements_published_at",
        "announcements",
        ["published_at_utc"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_announcements_published_at", table_name="announcements")
    op.drop_table("announcements")
