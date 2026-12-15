"""Database engine, session factory, and health probes."""

from collections.abc import Generator
from contextlib import contextmanager
from typing import Any

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings


def build_engine(
    database_url: str,
    *,
    pool_size: int = 10,
    max_overflow: int = 20,
    pool_recycle: int = 1800,
    echo: bool = False,
) -> Engine:
    """Create a SQLAlchemy engine tuned safely for MySQL 8.x or SQLite tests."""
    kwargs: dict[str, Any] = {
        "echo": echo,
        "future": True,
        "pool_pre_ping": True,
    }
    if database_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    else:
        kwargs["pool_size"] = pool_size
        kwargs["max_overflow"] = max_overflow
        kwargs["pool_recycle"] = pool_recycle
        if database_url.startswith("mysql"):
            kwargs["connect_args"] = {
                "charset": "utf8mb4",
                "init_command": "SET time_zone = '+00:00'",
            }
    return create_engine(database_url, **kwargs)


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    """Create configured SQLAlchemy session factory."""
    return sessionmaker(
        bind=engine,
        autocommit=False,
        autoflush=False,
        expire_on_commit=False,
    )


class DatabaseManager:
    """Holds runtime database engine and sessionmaker for dependency injection."""

    def __init__(self, settings: Settings | None = None) -> None:
        resolved = settings or get_settings()
        self.engine = build_engine(
            resolved.database_url,
            pool_size=resolved.db_pool_size,
            max_overflow=resolved.db_max_overflow,
            pool_recycle=resolved.db_pool_recycle_seconds,
            echo=resolved.db_echo,
        )
        self.session_factory = create_session_factory(self.engine)

    def get_session(self) -> Generator[Session, None, None]:
        """Yield a transactional database session per request."""
        session = self.session_factory()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    @contextmanager
    def session_scope(self) -> Generator[Session, None, None]:
        """Context manager for CLI scripts and background operations."""
        session = self.session_factory()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()

    def check_health(self) -> bool:
        """Verify live database connectivity."""
        with self.engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True

    def dispose(self) -> None:
        """Dispose pooled connections cleanly on shutdown."""
        self.engine.dispose()
