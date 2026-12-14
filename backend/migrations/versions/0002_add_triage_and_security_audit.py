"""Add inquiry assignment, status history, and security audit trail tables.

Revision ID: 0002_triage_and_audit
Revises: 0001_initial_schema
Create Date: 2026-12-14 08:30:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision: str = "0002_triage_and_audit"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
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
    with op.batch_alter_table("inquiries") as batch_op:
        batch_op.add_column(sa.Column("assigned_to_user_id", _pk_int(), nullable=True))
        batch_op.create_index(
            "ix_inquiries_assigned_status",
            ["assigned_to_user_id", "status"],
            unique=False,
        )
        batch_op.create_foreign_key(
            "fk_inquiries_assigned_to_user_id_users",
            "users",
            ["assigned_to_user_id"],
            ["id"],
            ondelete="SET NULL",
        )

    op.create_table(
        "inquiry_status_history",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("inquiry_id", _pk_int(), nullable=False),
        sa.Column("changed_by_user_id", _pk_int(), nullable=True),
        sa.Column(
            "previous_status",
            sa.Enum(
                "new",
                "in_review",
                "contacted",
                "qualified",
                "closed",
                "archived",
                name="inquiry_status",
            ),
            nullable=True,
        ),
        sa.Column(
            "new_status",
            sa.Enum(
                "new",
                "in_review",
                "contacted",
                "qualified",
                "closed",
                "archived",
                name="inquiry_status",
            ),
            nullable=False,
        ),
        sa.Column("internal_note", sa.Text(), nullable=True),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.ForeignKeyConstraint(
            ["changed_by_user_id"],
            ["users.id"],
            name=op.f("fk_inquiry_status_history_changed_by_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["inquiry_id"],
            ["inquiries.id"],
            name=op.f("fk_inquiry_status_history_inquiry_id_inquiries"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_inquiry_status_history")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_inquiry_history_inquiry_created",
        "inquiry_status_history",
        ["inquiry_id", "created_at_utc"],
        unique=False,
    )

    op.create_table(
        "security_audit_logs",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("actor_user_id", _pk_int(), nullable=True),
        sa.Column("event_type", sa.String(length=64), nullable=False),
        sa.Column("resource_type", sa.String(length=64), nullable=True),
        sa.Column("resource_public_id", sa.String(length=64), nullable=True),
        sa.Column("request_id", sa.String(length=64), nullable=True),
        sa.Column("client_ip_hash", sa.String(length=64), nullable=True),
        sa.Column(
            "outcome",
            sa.Enum("success", "denied", "failure", name="audit_outcome"),
            nullable=False,
        ),
        sa.Column("detail", sa.String(length=255), nullable=True),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.ForeignKeyConstraint(
            ["actor_user_id"],
            ["users.id"],
            name=op.f("fk_security_audit_logs_actor_user_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_security_audit_logs")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_security_audit_event_created",
        "security_audit_logs",
        ["event_type", "created_at_utc"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_table("security_audit_logs")
    op.drop_table("inquiry_status_history")

    with op.batch_alter_table("inquiries") as batch_op:
        batch_op.drop_constraint(
            "fk_inquiries_assigned_to_user_id_users",
            type_="foreignkey",
        )
        batch_op.drop_index("ix_inquiries_assigned_status")
        batch_op.drop_column("assigned_to_user_id")
