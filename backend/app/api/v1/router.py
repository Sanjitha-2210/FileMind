"""API Router V1 aggregator."""

from fastapi import APIRouter

from app.api.v1.endpoints import health, system

api_router = APIRouter()
api_router.include_router(health.router, tags=["Health"])
api_router.include_router(system.router, tags=["System"])
