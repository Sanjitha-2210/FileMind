"""Health check endpoint."""

import sys
from datetime import UTC, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import verify_auth_token
from app.db.session import get_db
from app.schemas.health import HealthResponse

router = APIRouter()


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Health check endpoint",
    dependencies=[Depends(verify_auth_token)],
)
async def check_health(db: Session = Depends(get_db)) -> HealthResponse:
    """Verifies that the backend and SQLite database connection are operating normally.

    Requires local session token in X-FileMind-Auth-Token header.
    """
    db_healthy = False
    try:
        db.execute(text("SELECT 1"))
        db_healthy = True
    except Exception:
        db_healthy = False

    return HealthResponse(
        status="ok" if db_healthy else "degraded",
        app_name=settings.APP_NAME,
        version=settings.APP_VERSION,
        environment=settings.APP_ENV,
        python_version=sys.version.split()[0],
        database_connected=db_healthy,
        timestamp=datetime.now(UTC).isoformat(),
    )
