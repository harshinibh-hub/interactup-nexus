"""FastAPI application factory and ASGI entrypoint."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.router import api_v1_router
from app.api.routes import health
from app.core.config import Settings, get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.db.session import DatabaseManager
from app.middleware.body_limit import BodySizeLimitMiddleware
from app.middleware.request_context import RequestContextMiddleware
from app.middleware.security_headers import SecurityHeadersMiddleware


def create_app(settings: Settings | None = None) -> FastAPI:
    """Construct configured FastAPI application instance."""
    resolved = settings or get_settings()
    configure_logging(resolved.log_level)
    db_manager = DatabaseManager(resolved)

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        try:
            yield
        finally:
            app.state.db_manager.dispose()

    docs_url = "/docs" if resolved.enable_openapi_docs else None
    redoc_url = "/redoc" if resolved.enable_openapi_docs else None
    openapi_url = (
        f"{resolved.api_v1_prefix}/openapi.json"
        if resolved.enable_openapi_docs
        else None
    )

    app = FastAPI(
        title=resolved.app_name,
        version="1.0.0",
        description=(
            "Backend API for InteractUp Nexus — public ecosystem reference catalog, "
            "validated inquiry persistence, and RBAC-protected staff operations."
        ),
        docs_url=docs_url,
        redoc_url=redoc_url,
        openapi_url=openapi_url,
        lifespan=lifespan,
    )

    app.state.settings = resolved
    app.state.db_manager = db_manager

    # Exception handlers
    register_exception_handlers(app)

    # Middleware stack (add innermost first so CORSMiddleware runs outermost)
    app.add_middleware(
        BodySizeLimitMiddleware,
        max_body_bytes=resolved.max_request_body_bytes,
        path_limits={
            f"{resolved.api_v1_prefix}/speaker-booth/transcribe": resolved.speaker_booth_max_audio_bytes + 65_536,
        },
    )
    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(
        SecurityHeadersMiddleware,
        api_v1_prefix=resolved.api_v1_prefix,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved.cors_origins_list,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Request-ID",
            "X-CSRF-Token",
            "X-Auth-Transport",
        ],
        expose_headers=["X-Request-ID", "Retry-After"],
    )

    # Routes
    app.include_router(health.router)
    app.include_router(api_v1_router, prefix=resolved.api_v1_prefix)

    return app


app = create_app()


