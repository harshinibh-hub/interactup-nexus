"""Database session and settings dependencies."""

from collections.abc import Generator

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.config import Settings


def get_app_settings(request: Request) -> Settings:
    """Return active Settings bound to FastAPI app state."""
    return request.app.state.settings


def get_db(request: Request) -> Generator[Session, None, None]:
    """Provide transactional SQLAlchemy Session per request."""
    yield from request.app.state.db_manager.get_session()
