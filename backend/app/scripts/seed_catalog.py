"""Idempotent seed script for canonical Ecosystem initiatives and Live Project tracks."""

from typing import TypedDict

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import DatabaseManager
from app.models.ecosystem import (
    AudienceTag,
    EcosystemInitiative,
    InitiativeAudience,
    LiveProjectTrack,
)


class _InitiativeSeed(TypedDict):
    slug: str
    name: str
    pillar: str
    description: str
    access_note: str
    audiences: list[AudienceTag]


class _TrackSeed(TypedDict):
    slug: str
    category_tag: str
    title: str
    summary: str
    detail_description: str
    is_featured: bool


CANONICAL_INITIATIVES: list[_InitiativeSeed] = [
    {
        "slug": "core-community",
        "name": "Core Student Community",
        "pillar": "Soft Skills & Stage",
        "description": "A student community centred on communication, participation and peer connection.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.STUDENT, AudienceTag.FOUNDER],
    },
    {
        "slug": "fluency-sessions",
        "name": "Fluency & Weekend Sessions",
        "pillar": "Soft Skills & Stage",
        "description": "Speaking and fluency practice through small-group sessions and weekend activities.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.STUDENT],
    },
    {
        "slug": "theatre",
        "name": "Weirdo Theatre Collective",
        "pillar": "Soft Skills & Stage",
        "description": "A theatre and creative expression community.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.FOUNDER],
    },
    {
        "slug": "mind-nutrients",
        "name": "Mind Nutrients",
        "pillar": "Hard Skills & Careers",
        "description": "An initiative focused on learning, ideas and personal development.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.STUDENT, AudienceTag.FOUNDER],
    },
    {
        "slug": "linkedin-branding",
        "name": "LinkedIn Personal Branding",
        "pillar": "Hard Skills & Careers",
        "description": "An initiative focused on professional presence and personal branding.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.STUDENT, AudienceTag.PROFESSIONAL],
    },
    {
        "slug": "inspiretalk",
        "name": "InspireTalk",
        "pillar": "Hard Skills & Careers",
        "description": "A platform for sharing ideas, insights and founder or professional experiences.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.STUDENT, AudienceTag.PROFESSIONAL, AudienceTag.FOUNDER],
    },
    {
        "slug": "professionals",
        "name": "InteractUp Professionals",
        "pillar": "Hard Skills & Careers",
        "description": "A professional connection and development initiative.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.PROFESSIONAL, AudienceTag.STUDENT],
    },
    {
        "slug": "live-projects",
        "name": "Live Projects",
        "pillar": "Execution & Startups",
        "description": "Real-world project opportunities, including field audits and market research.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.STUDENT, AudienceTag.BRAND, AudienceTag.COLLEGE],
    },
    {
        "slug": "blueprint-syndicate",
        "name": "Blueprint Syndicate",
        "pillar": "Execution & Startups",
        "description": "A founder-oriented initiative for developing and exploring early-stage ideas.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.FOUNDER],
    },
    {
        "slug": "startup-launchpad",
        "name": "Startup Launchpad / Start-Up Group",
        "pillar": "Execution & Startups",
        "description": "A pathway for student builders to explore startup development and collaboration.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.FOUNDER],
    },
    {
        "slug": "university-immersion",
        "name": "University Immersion Program",
        "pillar": "Execution & Startups",
        "description": "An experiential university programme combining learning and real-world exposure.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.COLLEGE, AudienceTag.STUDENT],
    },
    {
        "slug": "connect-circle",
        "name": "Connect Circle",
        "pillar": "Wellness & Global",
        "description": "Peer connection through smaller community circles.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.PROFESSIONAL],
    },
    {
        "slug": "interactup-social",
        "name": "InteractUp Social",
        "pillar": "Wellness & Global",
        "description": "A community initiative centred on social participation and engagement.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.PROFESSIONAL, AudienceTag.FOUNDER],
    },
    {
        "slug": "international",
        "name": "InteractUp International",
        "pillar": "Wellness & Global",
        "description": "An initiative connecting the community with international experiences.",
        "access_note": "Requires confirmation",
        "audiences": [AudienceTag.PROFESSIONAL, AudienceTag.FOUNDER],
    },
]

CANONICAL_PROJECT_TRACKS: list[_TrackSeed] = [
    {
        "slug": "mystery-audit",
        "category_tag": "AUDIT",
        "title": "Mystery Audit",
        "summary": "Understand customer experiences through structured store and branch audits.",
        "detail_description": "Evaluate customer experiences across stores and branches through structured, on-ground observations.",
        "is_featured": True,
    },
    {
        "slug": "fixed-asset-audit",
        "category_tag": "VERIFICATION",
        "title": "Fixed Asset Audit",
        "summary": "Physical asset verification, tagging and reconciliation.",
        "detail_description": "Verify physical assets, record asset details, support tagging and reconcile findings with existing records.",
        "is_featured": False,
    },
    {
        "slug": "stock-audit",
        "category_tag": "INVENTORY",
        "title": "Stock Audit",
        "summary": "Warehouse and inventory verification through on-ground teams.",
        "detail_description": "Conduct inventory checks and warehouse verification to help organisations understand stock accuracy.",
        "is_featured": False,
    },
    {
        "slug": "market-youth-research",
        "category_tag": "RESEARCH",
        "title": "Pan-India Market & Youth Research",
        "summary": "Primary research, field surveys and insights into youth markets.",
        "detail_description": "Gather primary research through field surveys and understand consumer and youth perspectives across markets.",
        "is_featured": True,
    },
    {
        "slug": "campus-activation",
        "category_tag": "ACTIVATION",
        "title": "Campus Activation & Youth Awareness",
        "summary": "Campus brand launches, engagement and awareness campaigns.",
        "detail_description": "Support campus-based brand launches, student engagement activities and awareness campaigns.",
        "is_featured": False,
    },
    {
        "slug": "corporate-collaborations",
        "category_tag": "COLLABORATION",
        "title": "Corporate Collaborations & Competitions",
        "summary": "Managed corporate competitions, case leagues and collaborations.",
        "detail_description": "Enable organisations to collaborate through managed competitions, case leagues and student engagement initiatives.",
        "is_featured": False,
    },
]


def seed_catalog(session: Session) -> tuple[int, int]:
    """Idempotently upsert initiatives and Live Project tracks."""
    initiative_count = 0
    for idx, item in enumerate(CANONICAL_INITIATIVES, start=1):
        existing = session.execute(
            select(EcosystemInitiative).where(EcosystemInitiative.slug == item["slug"])
        ).scalar_one_or_none()
        if existing is None:
            existing = EcosystemInitiative(
                slug=item["slug"],
                name=item["name"],
                pillar=item["pillar"],
                description=item["description"],
                access_note=item["access_note"],
                is_active=True,
                sort_order=idx,
            )
            for audience in item["audiences"]:
                existing.audiences.append(InitiativeAudience(audience=audience))
            session.add(existing)
        else:
            existing.name = item["name"]
            existing.pillar = item["pillar"]
            existing.description = item["description"]
            existing.access_note = item["access_note"]
            existing.is_active = True
            existing.sort_order = idx
            existing_tags = {row.audience for row in existing.audiences}
            target_tags = set(item["audiences"])
            existing.audiences = [
                row for row in existing.audiences if row.audience in target_tags
            ]
            for missing in target_tags - existing_tags:
                existing.audiences.append(InitiativeAudience(audience=missing))
        initiative_count += 1

    track_count = 0
    for idx, track in enumerate(CANONICAL_PROJECT_TRACKS, start=1):
        existing_track = session.execute(
            select(LiveProjectTrack).where(LiveProjectTrack.slug == track["slug"])
        ).scalar_one_or_none()
        if existing_track is None:
            existing_track = LiveProjectTrack(
                slug=track["slug"],
                category_tag=track["category_tag"],
                title=track["title"],
                summary=track["summary"],
                detail_description=track["detail_description"],
                is_featured=track["is_featured"],
                is_active=True,
                sort_order=idx,
            )
            session.add(existing_track)
        else:
            existing_track.category_tag = track["category_tag"]
            existing_track.title = track["title"]
            existing_track.summary = track["summary"]
            existing_track.detail_description = track["detail_description"]
            existing_track.is_featured = track["is_featured"]
            existing_track.is_active = True
            existing_track.sort_order = idx
        track_count += 1

    session.flush()
    return initiative_count, track_count


def main() -> None:
    settings = get_settings()
    db_manager = DatabaseManager(settings)
    try:
        with db_manager.session_scope() as session:
            initiatives, tracks = seed_catalog(session)
        print(f"Seeded {initiatives} initiatives and {tracks} live project tracks.")
    finally:
        db_manager.dispose()


if __name__ == "__main__":
    main()
