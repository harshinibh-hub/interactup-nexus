"""Health check route verifying API and MySQL database readiness."""

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status

from app.api.dependencies.database import get_app_settings
from app.core.config import Settings
from app.core.logging import get_logger
from app.core.security import utcnow
from app.schemas.common import HealthResponse

router = APIRouter(tags=["Health"])
logger = get_logger("app.health")


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Check service and database connectivity",
)
def health_check(
    request: Request,
    response: Response,
    settings: Annotated[Settings, Depends(get_app_settings)],
) -> HealthResponse:
    db_ok = False
    try:
        db_ok = request.app.state.db_manager.check_health()
    except Exception as exc:
        logger.warning(
            "Database health probe failed",
            extra={"extra_fields": {"exc_type": type(exc).__name__}},
        )

    if not db_ok:
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return HealthResponse(
            status="degraded",
            service=settings.app_name,
            environment=settings.app_env,
            database="unavailable",
            timestamp_utc=utcnow(),
        )

    return HealthResponse(
        status="ok",
        service=settings.app_name,
        environment=settings.app_env,
        database="connected",
        timestamp_utc=utcnow(),
    )
