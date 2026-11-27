"""Read-only system info endpoint."""

import platform

from fastapi import APIRouter, Depends

from app.core.security import verify_auth_token
from app.schemas.health import SystemInfoResponse

router = APIRouter()


@router.get(
    "/system/info",
    response_model=SystemInfoResponse,
    summary="Local system info",
    dependencies=[Depends(verify_auth_token)],
)
async def get_system_info() -> SystemInfoResponse:
    """Returns local operating system metadata and safety flags.

    Enforces local-first and read-only status indicators.
    """
    return SystemInfoResponse(
        platform=platform.system(),
        machine=platform.machine(),
        read_only_mode=True,
        cloud_connected=False,
    )
