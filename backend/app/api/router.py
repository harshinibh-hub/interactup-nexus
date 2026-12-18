"""Versioned API v1 router aggregation."""

from fastapi import APIRouter

from app.api.routes import (
    admin_inquiries,
    admin_management,
    announcements,
    assistant,
    auth,
    ecosystem,
    health,
    inquiries,
    speaker_booth,
    team,
)

api_v1_router = APIRouter()
api_v1_router.include_router(health.router)
api_v1_router.include_router(ecosystem.router)
api_v1_router.include_router(announcements.router)
api_v1_router.include_router(inquiries.router)
api_v1_router.include_router(assistant.router)
api_v1_router.include_router(speaker_booth.router)
api_v1_router.include_router(auth.router)
api_v1_router.include_router(admin_inquiries.router)
api_v1_router.include_router(admin_management.router)
api_v1_router.include_router(team.router)
