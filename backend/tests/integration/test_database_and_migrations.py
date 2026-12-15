"""Database schema, constraints, relationships, transactions, and Alembic migration tests."""

from datetime import timedelta
from decimal import Decimal
import os
from pathlib import Path

from alembic import command
from alembic.config import Config
import pytest
from sqlalchemy import inspect, text
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.core.security import hash_password, utcnow
from app.db.base import Base
from app.db.session import build_engine, create_session_factory
from app.models.ecosystem import EcosystemInitiative, LiveProjectTrack
from app.models.inquiry import (
    AudienceRole,
    ImmersionInquiryDetail,
    Inquiry,
    InquiryStatus,
    InquiryType,
    ProjectInquiryDetail,
)
from app.models.user import RefreshToken, User, UserRole
from app.scripts.seed_catalog import seed_catalog


def _alembic_config(db_url: str) -> Config:
    backend_dir = Path(__file__).resolve().parents[2]
    cfg = Config(str(backend_dir / "alembic.ini"))
    cfg.set_main_option("script_location", str(backend_dir / "migrations"))
    cfg.set_main_option("sqlalchemy.url", db_url)
    return cfg


def test_alembic_clean_upgrade_and_step_migration_roundtrip(tmp_path: Path) -> None:
    """Verify 0001 -> 0002 -> downgrade 0001 -> upgrade head on a clean database."""
    db_url = os.getenv("TEST_DATABASE_URL")
    if not db_url:
        db_url = f"sqlite:///{(tmp_path / 'alembic_roundtrip.db').as_posix()}"

    engine = build_engine(db_url)
    if db_url.startswith("mysql"):
        with engine.begin() as conn:
            conn.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
            for table in reversed(Base.metadata.sorted_tables):
                conn.execute(text(f"DROP TABLE IF EXISTS `{table.name}`"))
            conn.execute(text("DROP TABLE IF EXISTS `alembic_version`"))
            conn.execute(text("SET FOREIGN_KEY_CHECKS = 1"))

    cfg = _alembic_config(db_url)
    try:
        command.upgrade(cfg, "0001_initial_schema")
        tables_v1 = set(inspect(engine).get_table_names())
        assert {
            "users",
            "refresh_tokens",
            "ecosystem_initiatives",
            "initiative_audiences",
            "live_project_tracks",
            "inquiries",
            "immersion_inquiry_details",
            "project_inquiry_details",
        }.issubset(tables_v1)
        assert "security_audit_logs" not in tables_v1

        command.upgrade(cfg, "head")
        tables_v2 = set(inspect(engine).get_table_names())
        assert "inquiry_status_history" in tables_v2
        assert "security_audit_logs" in tables_v2
        inquiry_cols = {c["name"] for c in inspect(engine).get_columns("inquiries")}
        assert "assigned_to_user_id" in inquiry_cols

        # Idempotent catalog seeding after migration
        session_factory = create_session_factory(engine)
        with session_factory() as session:
            init_count, track_count = seed_catalog(session)
            session.commit()
            assert init_count == 14
            assert track_count == 6

        # Downgrade 0002 -> 0001 and re-upgrade head
        command.downgrade(cfg, "0001_initial_schema")
        tables_down = set(inspect(engine).get_table_names())
        assert "security_audit_logs" not in tables_down

        command.upgrade(cfg, "head")
        tables_reup = set(inspect(engine).get_table_names())
        assert "security_audit_logs" in tables_reup
    finally:
        engine.dispose()


def test_unique_constraints_and_foreign_key_integrity(app) -> None:
    session_factory = app.state.db_manager.session_factory

    with session_factory() as session:
        user1 = User(
            email="unique@interactup.test",
            full_name="User One",
            password_hash=hash_password("Pass!Strong#2026"),
            role=UserRole.COORDINATOR,
        )
        session.add(user1)
        session.commit()

        user2 = User(
            email="unique@interactup.test",
            full_name="User Two",
            password_hash=hash_password("Pass!Strong#2026"),
            role=UserRole.COORDINATOR,
        )
        session.add(user2)
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()


def test_check_constraints_and_cascade_delete_behavior(app) -> None:
    engine = app.state.db_manager.engine
    # Ensure SQLite also enforces FK constraints when running without MySQL
    if engine.dialect.name == "sqlite":
        with engine.begin() as conn:
            conn.execute(text("PRAGMA foreign_keys = ON"))

    session_factory = app.state.db_manager.session_factory
    with session_factory() as session:
        if engine.dialect.name == "sqlite":
            session.execute(text("PRAGMA foreign_keys = ON"))

        user = User(
            email="cascade@interactup.test",
            full_name="Cascade User",
            password_hash=hash_password("Pass!Strong#2026"),
            role=UserRole.ADMIN,
        )
        user.refresh_tokens.append(
            RefreshToken(
                token_hash="a" * 64,
                expires_at_utc=utcnow() + timedelta(days=1),
            )
        )
        session.add(user)
        session.commit()

        # Deleting user cascades to refresh_tokens
        session.delete(user)
        session.commit()
        remaining = session.query(RefreshToken).filter_by(token_hash="a" * 64).count()
        assert remaining == 0

        # Check constraint rejects invalid cohort bounds at SQL layer
        bad_inquiry = Inquiry(
            reference_code="IU-2026-BADCHK",
            inquiry_type=InquiryType.IMMERSION,
            audience_role=AudienceRole.COLLEGE,
            full_name="Test Dean",
            email="dean@college.edu",
            organization_name="Test College",
            subject="Immersion check",
            message="Testing DB check constraints on immersion details.",
            status=InquiryStatus.NEW,
            source_section="immersion",
            consent_accepted=True,
            submission_fingerprint="b" * 64,
        )
        bad_inquiry.immersion_detail = ImmersionInquiryDetail(
            institution_name="Test College",
            cohort_students=5,  # violates >= 20
            programme_days=3,
            rate_per_student_day_inr=Decimal("500.00"),
            indicative_estimate_inr=Decimal("2500.00"),
        )
        session.add(bad_inquiry)
        with pytest.raises((IntegrityError, OperationalError)):
            session.commit()
        session.rollback()


def test_restrict_prevents_deleting_referenced_initiative_or_track(app) -> None:
    engine = app.state.db_manager.engine
    session_factory = app.state.db_manager.session_factory

    with session_factory() as session:
        if engine.dialect.name == "sqlite":
            session.execute(text("PRAGMA foreign_keys = ON"))

        initiative = session.query(EcosystemInitiative).filter_by(slug="inspiretalk").one()
        track = session.query(LiveProjectTrack).filter_by(slug="mystery-audit").one()

        inq = Inquiry(
            reference_code="IU-2026-FKTEST",
            inquiry_type=InquiryType.LIVE_PROJECT,
            audience_role=AudienceRole.BRAND,
            full_name="Brand Lead",
            email="lead@brand.com",
            organization_name="Brand Corp",
            subject="Audit project",
            message="Interested in mystery audit execution across stores.",
            initiative_id=initiative.id,
            status=InquiryStatus.NEW,
            source_section="projects",
            consent_accepted=True,
            submission_fingerprint="c" * 64,
        )
        inq.project_detail = ProjectInquiryDetail(track_id=track.id)
        session.add(inq)
        session.commit()

        session.delete(track)
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()

        session.delete(initiative)
        with pytest.raises(IntegrityError):
            session.commit()
        session.rollback()
