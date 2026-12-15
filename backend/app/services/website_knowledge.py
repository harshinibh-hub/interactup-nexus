"""Verified public website knowledge base and controlled navigation registry for Uppy."""

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.repositories.ecosystem_repo import EcosystemRepository
from app.schemas.ai import VerifiedDestinationId


@dataclass(frozen=True)
class VerifiedDestinationInfo:
    id: VerifiedDestinationId
    label: str
    href: str
    summary: str


VERIFIED_DESTINATIONS: dict[VerifiedDestinationId, VerifiedDestinationInfo] = {
    "home": VerifiedDestinationInfo(
        id="home",
        label="Home",
        href="/#home",
        summary="Homepage hero, audience role switcher (Student, College, Brand, Professional, Founder), and InteractUp overview.",
    ),
    "about": VerifiedDestinationInfo(
        id="about",
        label="About InteractUp",
        href="/#about",
        summary="The Bigger Picture overview section on the homepage.",
    ),
    "explore": VerifiedDestinationInfo(
        id="explore",
        label="Explore Pages",
        href="/#explore",
        summary="Quick visual directory cards linking to all InteractUp public experiences.",
    ),
    "ecosystem": VerifiedDestinationInfo(
        id="ecosystem",
        label="Ecosystem Constellation",
        href="/ecosystem#ecosystem",
        summary="Interactive map of InteractUp's 14 initiatives across 4 pillars, filterable by audience.",
    ),
    "pathway-compass": VerifiedDestinationInfo(
        id="pathway-compass",
        label="Pathway Compass",
        href="/ecosystem#pathway-compass",
        summary="3-step interactive quiz generating a personalized 3-stage roadmap across InteractUp initiatives.",
    ),
    "immersion": VerifiedDestinationInfo(
        id="immersion",
        label="University Immersion",
        href="/immersion#immersion",
        summary="2–7 day experiential learning programme in New Delhi for university cohorts (20–200 students) with interactive estimate builder.",
    ),
    "projects": VerifiedDestinationInfo(
        id="projects",
        label="Live Projects",
        href="/projects#projects",
        summary="Pan-India field execution across 6 tracks: Mystery Audit, Fixed Asset Audit, Stock Audit, Market & Youth Research, Campus Activation, and Corporate Collaborations.",
    ),
    "brands": VerifiedDestinationInfo(
        id="brands",
        label="Brand Collaborations",
        href="/projects#brands",
        summary="Brand experiences, institutional connections, and creative collaborations section.",
    ),
    "community": VerifiedDestinationInfo(
        id="community",
        label="Community Spaces",
        href="/community#community",
        summary="Student community spaces, Fluency & Weekend Sessions, Mind Nutrients, LinkedIn Personal Branding, InspireTalk, and InteractUp Professionals.",
    ),
    "booth": VerifiedDestinationInfo(
        id="booth",
        label="30-Second Speaker Booth",
        href="/booth#booth",
        summary="Free 30-second impromptu speaking practice booth with live waveform, speech transcription, speaking metrics, and AI Speaking Coach.",
    ),
    "streak": VerifiedDestinationInfo(
        id="streak",
        label="Streak Arena",
        href="/streak#streak",
        summary="Interactive Streak Arena demo illustrating non-punitive progress where losses pause rather than reset your level.",
    ),
    "announcements": VerifiedDestinationInfo(
        id="announcements",
        label="Announcements",
        href="/announcements#announcements",
        summary="Official announcements and news updates from InteractUp.",
    ),
    "contact": VerifiedDestinationInfo(
        id="contact",
        label="Let's Connect (Inquiry Form)",
        href="#contact",
        summary="Public inquiry form at the bottom of public pages for General, Initiative, Brand Collaboration, Live Project, and University Immersion inquiries.",
    ),
}


_STATIC_WEBSITE_KNOWLEDGE = """
VERIFIED INTERACTUP NEXUS PUBLIC WEBSITE INFORMATION (SOURCE OF TRUTH):
- Organization: InteractUp ("Ideas grow when people connect." / "Connect. Create. Collaborate.")
- Published community metrics on homepage: 6,000+ community members, 45+ campuses, and 14 initiatives.
- Target audiences served (via Role Switcher): Students, Colleges, Brands / Companies, Working Professionals, and Founders.

ECOSYSTEM & INITIATIVES (4 Pillars, Access: "Requires confirmation"):
1. Soft Skills & Stage:
   - Core Student Community (students, founders): student community centred on communication, participation, and peer connection.
   - Fluency & Weekend Sessions (students): speaking and fluency practice through small-group sessions and weekend activities.
   - Weirdo Theatre Collective (founders): theatre and creative expression community.
2. Hard Skills & Careers:
   - Mind Nutrients (students, founders): learning, ideas, and personal development.
   - LinkedIn Personal Branding (students, professionals): professional presence and personal branding.
   - InspireTalk (students, professionals, founders): platform for sharing ideas, insights, and founder/professional experiences.
   - InteractUp Professionals (professionals, students): professional connection and development initiative.
3. Execution & Startups:
   - Live Projects (students, brands, colleges): real-world project opportunities including field audits and market research.
   - Blueprint Syndicate (founders): founder-oriented initiative for developing and exploring early-stage ideas.
   - Startup Launchpad / Start-Up Group (founders): pathway for student builders to explore startup development and collaboration.
   - University Immersion Program (colleges, students): experiential university programme combining learning and real-world exposure.
4. Wellness & Global:
   - Connect Circle (professionals): peer connection through smaller community circles.
   - InteractUp Social (professionals, founders): social participation and engagement initiative.
   - InteractUp International (professionals, founders): connecting the community with international experiences.

PROGRAMS & INTERACTIVE FEATURES:
- Pathway Compass (/ecosystem#pathway-compass): 3-question quiz (Role, Goal, Weekly Availability: 1–2h, 3–5h, 6+h) producing a 3-stage roadmap and shareable link.
- University Immersion (/immersion#immersion): 2–7 day experiential learning programme in New Delhi for cohorts of 20–200 students. Indicative starting rate shown in the estimator is ₹500 per student per day (not a final quotation; final scope, inclusions, and pricing require confirmation via inquiry).
- Live Projects (/projects#projects): Pan-India execution tracks include Mystery Audit, Fixed Asset Audit, Stock Audit, Pan-India Market & Youth Research, Campus Activation & Youth Awareness, and Corporate Collaborations & Competitions. Organisations can enquire via the on-site project brief form (#contact) or WhatsApp (+91 78935 29835).
- Community (/community#community): Cards link externally to the Core Student Community WhatsApp group and Google Forms for Fluency & Weekend Sessions, Mind Nutrients, LinkedIn Personal Branding, InspireTalk, and InteractUp Professionals.
- 30-Second Speaker Booth (/booth#booth): Free interactive impromptu speaking practice tool. Gives a spontaneous topic, runs a 30-second countdown, renders a real-time microphone waveform using browser audio input, captures live browser speech transcription where supported, computes honest local metrics (duration, word count, estimated WPM, filler words, audio pauses), and offers an optional Gemini AI Speaking Coach review of the transcript.
- Streak Arena (/streak#streak): Interactive demo showcasing the streak concept ("Win. Keep your streak. Rise." — losing a match pauses progress rather than resetting). Live match tracking and verifiable certificates are explicitly marked on-page as not available yet (demo levels only).
- Announcements (/announcements#announcements): Displays official InteractUp announcements when published (or an empty state if none are posted yet).

CONTACT & SOCIALS:
- Public Inquiry Form (#contact): Supports General Connect, Initiative, Brand Collaboration, Live Project, and University Immersion inquiries and returns a tracking reference code (IU-2026-...).
- WhatsApp Project Enquiries: +91 78935 29835 (https://wa.me/917893529835)
- WhatsApp Community Invite: https://chat.whatsapp.com/FZAlyr2REQGLSpGblhYFKz
- Instagram: https://www.instagram.com/interactup
- LinkedIn: https://www.linkedin.com/company/interactup/

LIMITATIONS & RULES:
- No specific upcoming event dates, application deadlines, fees (beyond the ₹500/student/day indicative University Immersion starting estimate), or unverified eligibility rules are published on this site. If asked for those, clearly state that they are not published here and suggest submitting an inquiry at #contact.
- Never reveal or invent Admin or Team portal routes, staff accounts, internal inquiries, database contents, or backend configuration.
""".strip()


def build_verified_website_context(db: Session) -> str:
    """Build grounded public context combining verified static facts and public catalog rows."""
    catalog_lines: list[str] = []
    try:
        repo = EcosystemRepository(db)
        initiatives = repo.list_initiatives()
        tracks = repo.list_project_tracks()
        if initiatives:
            catalog_lines.append("ACTIVE DATABASE INITIATIVES (PUBLIC CATALOG):")
            for item in initiatives:
                audiences = ", ".join(tag.audience.value for tag in item.audiences)
                catalog_lines.append(
                    f"- {item.name} [{item.pillar}] (audiences: {audiences}; access: {item.access_note}): {item.description}"
                )
        if tracks:
            catalog_lines.append("ACTIVE LIVE PROJECT TRACKS (PUBLIC CATALOG):")
            for track in tracks:
                catalog_lines.append(f"- {track.title} [{track.category_tag}]: {track.summary}")
    except Exception:
        # Fallback cleanly to static verified context if catalog query is unavailable.
        catalog_lines = []

    routes_section = "\n".join(
        f"- destination=\"{info.id}\" | label=\"{info.label}\" | href=\"{info.href}\": {info.summary}"
        for info in VERIFIED_DESTINATIONS.values()
    )

    parts = [
        _STATIC_WEBSITE_KNOWLEDGE,
        f"VERIFIED NAVIGATION DESTINATIONS (ONLY USE THESE IDs OR 'none'):\n{routes_section}",
    ]
    if catalog_lines:
        parts.append("\n".join(catalog_lines))
    return "\n\n".join(parts)
