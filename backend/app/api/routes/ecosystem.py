"""Public read-only catalog routes for Ecosystem initiatives and Live Projects tracks."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies.database import get_db
from app.models.ecosystem import AudienceTag
from app.schemas.ecosystem import EcosystemOverviewResponse, LiveProjectsOverviewResponse
from app.services.ecosystem_service import EcosystemService

router = APIRouter(tags=["Catalog"])


@router.get(
    "/ecosystem/initiatives",
    response_model=EcosystemOverviewResponse,
    summary="List active InteractUp ecosystem initiatives",
)
def list_ecosystem_initiatives(
    db: Annotated[Session, Depends(get_db)],
    audience: Annotated[AudienceTag | None, Query()] = None,
    pillar: Annotated[str | None, Query(min_length=2, max_length=80)] = None,
) -> EcosystemOverviewResponse:
    return EcosystemService(db).get_initiatives_overview(
        audience=audience,
        pillar=pillar,
    )


@router.get(
    "/projects/tracks",
    response_model=LiveProjectsOverviewResponse,
    summary="List active Live Projects execution tracks",
)
def list_live_project_tracks(
    db: Annotated[Session, Depends(get_db)],
) -> LiveProjectsOverviewResponse:
    return EcosystemService(db).get_live_projects_overview()
