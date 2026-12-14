"""Repository for ecosystem initiatives and live project tracks."""

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models.ecosystem import (
    AudienceTag,
    EcosystemInitiative,
    InitiativeAudience,
    LiveProjectTrack,
)
from app.models.inquiry import Inquiry, ProjectInquiryDetail


class EcosystemRepository:
    def __init__(self, session: Session) -> None:
        self.session = session

    def list_initiatives(
        self,
        *,
        audience: AudienceTag | None = None,
        pillar: str | None = None,
    ) -> list[EcosystemInitiative]:
        stmt = (
            select(EcosystemInitiative)
            .options(selectinload(EcosystemInitiative.audiences))
            .where(EcosystemInitiative.is_active.is_(True))
        )
        if pillar:
            stmt = stmt.where(EcosystemInitiative.pillar == pillar.strip())
        if audience is not None:
            stmt = stmt.join(EcosystemInitiative.audiences).where(
                InitiativeAudience.audience == audience
            )
        stmt = stmt.order_by(EcosystemInitiative.sort_order.asc(), EcosystemInitiative.id.asc())
        return list(self.session.execute(stmt).scalars().unique().all())

    def list_all_initiatives(self) -> list[EcosystemInitiative]:
        stmt = (
            select(EcosystemInitiative)
            .options(selectinload(EcosystemInitiative.audiences))
            .order_by(EcosystemInitiative.sort_order.asc(), EcosystemInitiative.id.asc())
        )
        return list(self.session.execute(stmt).scalars().unique().all())

    def get_initiative_by_slug(self, slug: str) -> EcosystemInitiative | None:
        stmt = (
            select(EcosystemInitiative)
            .options(selectinload(EcosystemInitiative.audiences))
            .where(EcosystemInitiative.slug == slug.strip())
        )
        return self.session.execute(stmt).scalar_one_or_none()

    def get_active_initiative_by_slug(self, slug: str) -> EcosystemInitiative | None:
        stmt = (
            select(EcosystemInitiative)
            .options(selectinload(EcosystemInitiative.audiences))
            .where(
                EcosystemInitiative.slug == slug.strip(),
                EcosystemInitiative.is_active.is_(True),
            )
        )
        return self.session.execute(stmt).scalar_one_or_none()

    def count_initiative_references(self) -> dict[int, int]:
        stmt = (
            select(Inquiry.initiative_id, func.count(Inquiry.id))
            .where(Inquiry.initiative_id.is_not(None))
            .group_by(Inquiry.initiative_id)
        )
        return {int(init_id): int(cnt) for init_id, cnt in self.session.execute(stmt).all()}

    def list_project_tracks(self) -> list[LiveProjectTrack]:
        stmt = (
            select(LiveProjectTrack)
            .where(LiveProjectTrack.is_active.is_(True))
            .order_by(LiveProjectTrack.sort_order.asc(), LiveProjectTrack.id.asc())
        )
        return list(self.session.execute(stmt).scalars().all())

    def list_all_project_tracks(self) -> list[LiveProjectTrack]:
        stmt = select(LiveProjectTrack).order_by(
            LiveProjectTrack.sort_order.asc(), LiveProjectTrack.id.asc()
        )
        return list(self.session.execute(stmt).scalars().all())

    def get_track_by_slug(self, slug: str) -> LiveProjectTrack | None:
        stmt = select(LiveProjectTrack).where(LiveProjectTrack.slug == slug.strip())
        return self.session.execute(stmt).scalar_one_or_none()

    def get_active_track_by_slug(self, slug: str) -> LiveProjectTrack | None:
        stmt = select(LiveProjectTrack).where(
            LiveProjectTrack.slug == slug.strip(),
            LiveProjectTrack.is_active.is_(True),
        )
        return self.session.execute(stmt).scalar_one_or_none()

    def count_track_references(self) -> dict[int, int]:
        stmt = (
            select(ProjectInquiryDetail.track_id, func.count(ProjectInquiryDetail.inquiry_id))
            .where(ProjectInquiryDetail.track_id.is_not(None))
            .group_by(ProjectInquiryDetail.track_id)
        )
        return {int(track_id): int(cnt) for track_id, cnt in self.session.execute(stmt).all()}
