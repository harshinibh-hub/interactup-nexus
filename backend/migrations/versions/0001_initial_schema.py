"""Initial MySQL schema for catalog, staff auth, and normalized public inquiries.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-14 08:25:00
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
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
        "users",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("public_id", sa.String(length=36), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column(
            "role",
            sa.Enum("admin", "coordinator", name="user_role"),
            nullable=False,
        ),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column(
            "failed_login_attempts",
            sa.Integer(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("locked_until_utc", _utc_dt(), nullable=True),
        sa.Column("last_login_at_utc", _utc_dt(), nullable=True),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.Column("updated_at_utc", _utc_dt(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_users")),
        sa.UniqueConstraint("email", name=op.f("uq_users_email")),
        sa.UniqueConstraint("public_id", name=op.f("uq_users_public_id")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )

    op.create_table(
        "refresh_tokens",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("user_id", _pk_int(), nullable=False),
        sa.Column("token_hash", sa.String(length=64), nullable=False),
        sa.Column("expires_at_utc", _utc_dt(), nullable=False),
        sa.Column("revoked_at_utc", _utc_dt(), nullable=True),
        sa.Column("user_agent", sa.String(length=255), nullable=True),
        sa.Column("client_ip_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name=op.f("fk_refresh_tokens_user_id_users"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_refresh_tokens")),
        sa.UniqueConstraint("token_hash", name=op.f("uq_refresh_tokens_token_hash")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_refresh_tokens_user_expires",
        "refresh_tokens",
        ["user_id", "expires_at_utc"],
        unique=False,
    )

    op.create_table(
        "ecosystem_initiatives",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("name", sa.String(length=120), nullable=False),
        sa.Column("pillar", sa.String(length=80), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("access_note", sa.String(length=120), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.Column("updated_at_utc", _utc_dt(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ecosystem_initiatives")),
        sa.UniqueConstraint("slug", name=op.f("uq_ecosystem_initiatives_slug")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_ecosystem_initiatives_pillar_sort",
        "ecosystem_initiatives",
        ["pillar", "sort_order"],
        unique=False,
    )

    op.create_table(
        "initiative_audiences",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("initiative_id", _pk_int(), nullable=False),
        sa.Column(
            "audience",
            sa.Enum(
                "student",
                "college",
                "brand",
                "professional",
                "founder",
                name="audience_tag",
            ),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(
            ["initiative_id"],
            ["ecosystem_initiatives.id"],
            name=op.f("fk_initiative_audiences_initiative_id_ecosystem_initiatives"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_initiative_audiences")),
        sa.UniqueConstraint(
            "initiative_id",
            "audience",
            name="uq_initiative_audience",
        ),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_initiative_audiences_audience",
        "initiative_audiences",
        ["audience"],
        unique=False,
    )

    op.create_table(
        "live_project_tracks",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("slug", sa.String(length=64), nullable=False),
        sa.Column("category_tag", sa.String(length=40), nullable=False),
        sa.Column("title", sa.String(length=140), nullable=False),
        sa.Column("summary", sa.String(length=280), nullable=False),
        sa.Column("detail_description", sa.Text(), nullable=False),
        sa.Column("is_featured", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("1")),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.Column("updated_at_utc", _utc_dt(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_live_project_tracks")),
        sa.UniqueConstraint("slug", name=op.f("uq_live_project_tracks_slug")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_live_project_tracks_sort",
        "live_project_tracks",
        ["sort_order"],
        unique=False,
    )

    op.create_table(
        "inquiries",
        sa.Column("id", _pk_int(), autoincrement=True, nullable=False),
        sa.Column("public_id", sa.String(length=36), nullable=False),
        sa.Column("reference_code", sa.String(length=24), nullable=False),
        sa.Column(
            "inquiry_type",
            sa.Enum(
                "general",
                "initiative",
                "brand_collaboration",
                "live_project",
                "immersion",
                name="inquiry_type",
            ),
            nullable=False,
        ),
        sa.Column(
            "audience_role",
            sa.Enum(
                "student",
                "college",
                "brand",
                "professional",
                "founder",
                "other",
                name="audience_role",
            ),
            nullable=False,
        ),
        sa.Column("full_name", sa.String(length=120), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("phone", sa.String(length=24), nullable=True),
        sa.Column("organization_name", sa.String(length=160), nullable=True),
        sa.Column("city", sa.String(length=100), nullable=True),
        sa.Column("subject", sa.String(length=180), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("initiative_id", _pk_int(), nullable=True),
        sa.Column(
            "status",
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
        sa.Column("source_section", sa.String(length=64), nullable=False),
        sa.Column(
            "consent_accepted",
            sa.Boolean(),
            nullable=False,
            server_default=sa.text("1"),
        ),
        sa.Column("submission_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("client_ip_hash", sa.String(length=64), nullable=True),
        sa.Column("created_at_utc", _utc_dt(), nullable=False),
        sa.Column("updated_at_utc", _utc_dt(), nullable=False),
        sa.ForeignKeyConstraint(
            ["initiative_id"],
            ["ecosystem_initiatives.id"],
            name=op.f("fk_inquiries_initiative_id_ecosystem_initiatives"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_inquiries")),
        sa.UniqueConstraint("public_id", name=op.f("uq_inquiries_public_id")),
        sa.UniqueConstraint("reference_code", name=op.f("uq_inquiries_reference_code")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )
    op.create_index(
        "ix_inquiries_status_created",
        "inquiries",
        ["status", "created_at_utc"],
        unique=False,
    )
    op.create_index(
        "ix_inquiries_type_created",
        "inquiries",
        ["inquiry_type", "created_at_utc"],
        unique=False,
    )
    op.create_index(
        "ix_inquiries_email_created",
        "inquiries",
        ["email", "created_at_utc"],
        unique=False,
    )
    op.create_index(
        "ix_inquiries_fingerprint_created",
        "inquiries",
        ["submission_fingerprint", "created_at_utc"],
        unique=False,
    )

    op.create_table(
        "immersion_inquiry_details",
        sa.Column("inquiry_id", _pk_int(), nullable=False),
        sa.Column("institution_name", sa.String(length=160), nullable=False),
        sa.Column("cohort_students", sa.Integer(), nullable=False),
        sa.Column("programme_days", sa.Integer(), nullable=False),
        sa.Column(
            "rate_per_student_day_inr",
            sa.Numeric(precision=10, scale=2),
            nullable=False,
        ),
        sa.Column(
            "indicative_estimate_inr",
            sa.Numeric(precision=12, scale=2),
            nullable=False,
        ),
        sa.Column("preferred_start_month", sa.String(length=32), nullable=True),
        sa.CheckConstraint(
            "cohort_students >= 20 AND cohort_students <= 200",
            name=op.f("ck_immersion_inquiry_details_cohort_students_range"),
        ),
        sa.CheckConstraint(
            "programme_days >= 2 AND programme_days <= 7",
            name=op.f("ck_immersion_inquiry_details_programme_days_range"),
        ),
        sa.ForeignKeyConstraint(
            ["inquiry_id"],
            ["inquiries.id"],
            name=op.f("fk_immersion_inquiry_details_inquiry_id_inquiries"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("inquiry_id", name=op.f("pk_immersion_inquiry_details")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )

    op.create_table(
        "project_inquiry_details",
        sa.Column("inquiry_id", _pk_int(), nullable=False),
        sa.Column("track_id", _pk_int(), nullable=True),
        sa.Column(
            "organization_type",
            sa.Enum(
                "brand",
                "corporate",
                "startup",
                "agency",
                "institution",
                "other",
                name="organization_type",
            ),
            nullable=False,
        ),
        sa.Column("target_locations", sa.String(length=200), nullable=True),
        sa.Column("estimated_timeline", sa.String(length=120), nullable=True),
        sa.ForeignKeyConstraint(
            ["inquiry_id"],
            ["inquiries.id"],
            name=op.f("fk_project_inquiry_details_inquiry_id_inquiries"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["track_id"],
            ["live_project_tracks.id"],
            name=op.f("fk_project_inquiry_details_track_id_live_project_tracks"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("inquiry_id", name=op.f("pk_project_inquiry_details")),
        mysql_charset="utf8mb4",
        mysql_collate="utf8mb4_unicode_ci",
        mysql_engine="InnoDB",
    )


def downgrade() -> None:
    op.drop_table("project_inquiry_details")
    op.drop_table("immersion_inquiry_details")
    op.drop_table("inquiries")
    op.drop_table("live_project_tracks")
    op.drop_table("initiative_audiences")
    op.drop_table("ecosystem_initiatives")
    op.drop_table("refresh_tokens")
    op.drop_table("users")
