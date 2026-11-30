"""API endpoints for Whole-System Drive Discovery & Scanner Policies."""

from fastapi import APIRouter, Depends

from app.core.security import verify_auth_token
from app.schemas.system_management import (
    DriveInfoItem,
    DrivesListResponse,
    ScanPolicyInfo,
)
from app.services.drive_service import drive_service
from app.services.scanner_policy import PROTECTED_SYSTEM_DIRECTORIES

router = APIRouter()


@router.get(
    "",
    response_model=DrivesListResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="List all dynamically discovered logical drives",
)
def list_drives() -> DrivesListResponse:
    """Discovers and returns all mounted drives on the Windows machine."""
    drives_raw = drive_service.discover_drives(persist=False, force_refresh=False)
    items = [DriveInfoItem(**d) for d in drives_raw]
    return DrivesListResponse(
        drives=items,
        total_drives=len(items),
        system_drive=drive_service.system_drive,
    )


@router.post(
    "/refresh",
    response_model=DrivesListResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Force refresh logical drive discovery",
)
def refresh_drives() -> DrivesListResponse:
    """Forces dynamic re-querying of all connected drives."""
    drive_service.invalidate_cache()
    drives_raw = drive_service.discover_drives(persist=True, force_refresh=True)
    items = [DriveInfoItem(**d) for d in drives_raw]
    return DrivesListResponse(
        drives=items,
        total_drives=len(items),
        system_drive=drive_service.system_drive,
    )


@router.get(
    "/policies",
    response_model=ScanPolicyInfo,
    dependencies=[Depends(verify_auth_token)],
    summary="Get current scanning policy rules",
)
def get_scan_policies() -> ScanPolicyInfo:
    """Returns the Windows protection policy rules applied during whole-drive traversal."""
    return ScanPolicyInfo(
        protected_system_paths=sorted(PROTECTED_SYSTEM_DIRECTORIES),
        skip_reparse_points=True,
        skip_recycle_bin=True,
        allowed_scan_roots=[
            "User profile directories",
            "Secondary drives (D:, E:)",
            "Custom data folders",
        ],
        description="Prevents recursion loops and protects core Windows system files and Program Files from accidental traversal.",
    )
