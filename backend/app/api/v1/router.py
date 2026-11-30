"""API Router V1 aggregator."""

from fastapi import APIRouter

from app.api.v1.endpoints import (
    applications,
    drives,
    health,
    organization,
    project_intelligence,
    scans,
    storage,
    system,
)

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(system.router, tags=["System"])
api_router.include_router(scans.router, prefix="/scans", tags=["Scans"])
api_router.include_router(organization.router, prefix="/organization", tags=["Organization"])
api_router.include_router(drives.router, prefix="/drives", tags=["Drives"])
api_router.include_router(applications.router, prefix="/applications", tags=["Applications"])
api_router.include_router(storage.router, prefix="/storage", tags=["Storage"])
api_router.include_router(project_intelligence.router, prefix="/projects", tags=["Project Intelligence"])
