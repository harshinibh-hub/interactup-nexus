"""Shared pytest fixtures supporting both isolated SQLite and live MySQL 8.x."""

from collections.abc import Generator
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.rate_limiter import rate_limiter
from app.core.security import hash_password
from app.db.base import Base
from app.main import create_app
from app.models.user import User, UserRole
from app.scripts.seed_catalog import seed_catalog


@pytest.fixture()
def test_settings(tmp_path: Path) -> Settings:
    """Create isolated settings; uses TEST_DATABASE_URL (MySQL) when supplied."""
    db_url = os.getenv("TEST_DATABASE_URL")
    if not db_url:
        db_url = f"sqlite:///{(tmp_path / 'test_interactup.db').as_posix()}"

    return Settings(
        app_env="test",
        debug=False,
        database_url=db_url,
        jwt_secret_key="test-jwt-secret-key-at-least-32-chars-long-2026",
        ip_hash_pepper="test-ip-hash-pepper-secret-2026",
        cors_allowed_origins="http://localhost:5173,http://127.0.0.1:5173",
        max_request_body_bytes=16384,
        rate_limit_inquiry_max=20,
        rate_limit_inquiry_window_seconds=300,
        rate_limit_auth_max=20,
        rate_limit_auth_window_seconds=300,
        auth_max_failed_attempts=5,
        auth_lockout_minutes=15,
        enable_openapi_docs=True,
    )


@pytest.fixture()
def app(test_settings: Settings) -> Generator[FastAPI, None, None]:
    """Create FastAPI app with clean schema and seeded catalog per test."""
    rate_limiter.reset()
    application = create_app(test_settings)
    engine = application.state.db_manager.engine

    # Ensure clean tables in isolated test database (never run against production!)
    if test_settings.database_url.startswith("mysql"):
        with engine.begin() as conn:
            conn.execute(text("SET FOREIGN_KEY_CHECKS = 0"))
            for table in reversed(Base.metadata.sorted_tables):
                conn.execute(text(f"DROP TABLE IF EXISTS `{table.name}`"))
            conn.execute(text("DROP TABLE IF EXISTS `alembic_version`"))
            conn.execute(text("SET FOREIGN_KEY_CHECKS = 1"))
    else:
        Base.metadata.drop_all(bind=engine)

    Base.metadata.create_all(bind=engine)

    with application.state.db_manager.session_scope() as session:
        seed_catalog(session)

    yield application

    application.state.db_manager.dispose()
    rate_limiter.reset()


@pytest.fixture()
def client(app: FastAPI) -> Generator[TestClient, None, None]:
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture()
def db_session(app: FastAPI) -> Generator[Session, None, None]:
    with app.state.db_manager.session_scope() as session:
        yield session


@pytest.fixture()
def staff_users(app: FastAPI) -> dict[str, dict[str, str]]:
    """Provision one admin and one coordinator user for RBAC & auth tests."""
    admin_password = "Admin!Strong#Pass2026"
    coord_password = "Coord!Strong#Pass2026"
    with app.state.db_manager.session_scope() as session:
        admin = User(
            email="admin@example.com",
            full_name="Test Admin",
            password_hash=hash_password(admin_password),
            role=UserRole.ADMIN,
            is_active=True,
        )
        coordinator = User(
            email="coordinator@example.com",
            full_name="Test Coordinator",
            password_hash=hash_password(coord_password),
            role=UserRole.COORDINATOR,
            is_active=True,
        )
        session.add_all([admin, coordinator])
        session.flush()
        return {
            "admin": {
                "public_id": admin.public_id,
                "email": admin.email,
                "password": admin_password,
            },
            "coordinator": {
                "public_id": coordinator.public_id,
                "email": coordinator.email,
                "password": coord_password,
            },
        }
