"""Public read-only catalog schemas for Ecosystem and Live Projects."""

from pydantic import BaseModel, ConfigDict


class EcosystemInitiativeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    slug: str
    name: str
    pillar: str
    description: str
    access_note: str
    audiences: list[str]
    sort_order: int


class EcosystemOverviewResponse(BaseModel):
    pillars: list[str]
    total_initiatives: int
    initiatives: list[EcosystemInitiativeResponse]


class LiveProjectTrackResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    slug: str
    category_tag: str
    title: str
    summary: str
    detail_description: str
    is_featured: bool
    sort_order: int


class LiveProjectsOverviewResponse(BaseModel):
    total_tracks: int
    tracks: list[LiveProjectTrackResponse]
