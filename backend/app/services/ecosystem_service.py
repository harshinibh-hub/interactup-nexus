"""Service for public Ecosystem and Live Projects catalog queries."""

from sqlalchemy.orm import Session

from app.models.ecosystem import AudienceTag
from app.repositories.ecosystem_repo import EcosystemRepository
from app.schemas.ecosystem import (
    EcosystemInitiativeResponse,
    EcosystemOverviewResponse,
    LiveProjectsOverviewResponse,
    LiveProjectTrackResponse,
)


class EcosystemService:
    def __init__(self, session: Session) -> None:
        self.repo = EcosystemRepository(session)

    def get_initiatives_overview(
        self,
        *,
        audience: AudienceTag | None = None,
        pillar: str | None = None,
    ) -> EcosystemOverviewResponse:
        rows = self.repo.list_initiatives(audience=audience, pillar=pillar)
        items = [
            EcosystemInitiativeResponse(
                slug=row.slug,
                name=row.name,
                pillar=row.pillar,
                description=row.description,
                access_note=row.access_note,
                audiences=[tag.audience.value for tag in row.audiences],
                sort_order=row.sort_order,
            )
            for row in rows
        ]
        pillars: list[str] = []
        for item in items:
            if item.pillar not in pillars:
                pillars.append(item.pillar)
        return EcosystemOverviewResponse(
            pillars=pillars,
            total_initiatives=len(items),
            initiatives=items,
        )

    def get_live_projects_overview(self) -> LiveProjectsOverviewResponse:
        tracks = self.repo.list_project_tracks()
        items = [LiveProjectTrackResponse.model_validate(track) for track in tracks]
        return LiveProjectsOverviewResponse(
            total_tracks=len(items),
            tracks=items,
        )
