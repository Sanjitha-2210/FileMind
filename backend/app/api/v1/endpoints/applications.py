"""API endpoints for Installed Application Inventory, Health Monitoring & Management."""

import logging
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.security import verify_auth_token
from app.db.session import get_db
from app.schemas.system_management import (
    ApplicationActionRequest,
    ApplicationActionResponse,
    ApplicationItem,
    ApplicationsResponse,
)
from app.services.app_inventory import ApplicationInventoryService, app_inventory_service

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get(
    "",
    response_model=ApplicationsResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="List all installed applications with health status and update indicators",
)
def list_applications(db: Session = Depends(get_db)) -> ApplicationsResponse:
    """Returns installed applications with health monitoring, multi-instance grouping, and update status."""
    service = ApplicationInventoryService(db)
    summary = service.get_applications_summary()
    items = [
        ApplicationItem(
            id=a["id"],
            name=a["name"],
            publisher=a["publisher"],
            version=a["version"],
            latest_version=a.get("latest_version", ""),
            is_outdated=a.get("is_outdated", False),
            install_location=a["install_location"],
            executable_path=a.get("executable_path", ""),
            display_icon=a.get("display_icon", ""),
            uninstall_string=a.get("uninstall_string", ""),
            quiet_uninstall_string=a.get("quiet_uninstall_string", ""),
            install_date=a["install_date"],
            estimated_size_bytes=a["estimated_size_bytes"],
            app_type=a["app_type"],
            health_status=a.get("health_status", "healthy"),
            health_notes=a.get("health_notes", ""),
            is_multiple_installation=a.get("is_multiple_installation", False),
            multiple_instance_group=a.get("multiple_instance_group", ""),
            supported_actions=a.get("supported_actions", ["open", "open_folder", "check_update", "uninstall"]),
            can_move=False,
            safety_note=a.get("safety_note", ""),
        )
        for a in summary["applications"]
    ]
    return ApplicationsResponse(
        applications=items,
        total_count=summary["total_count"],
        healthy_count=summary["healthy_count"],
        attention_count=summary["attention_count"],
        outdated_count=summary["outdated_count"],
        multiple_instances_count=summary["multiple_instances_count"],
    )


@router.post(
    "/scan",
    response_model=ApplicationsResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Refresh installed applications scan across all sources",
)
def refresh_applications(db: Session = Depends(get_db)) -> ApplicationsResponse:
    """Forces multi-source rescan across Registry, Store, package managers, and specific paths."""
    service = ApplicationInventoryService(db)
    summary = service.refresh_inventory()
    items = [
        ApplicationItem(
            id=a["id"],
            name=a["name"],
            publisher=a["publisher"],
            version=a["version"],
            latest_version=a.get("latest_version", ""),
            is_outdated=a.get("is_outdated", False),
            install_location=a["install_location"],
            executable_path=a.get("executable_path", ""),
            display_icon=a.get("display_icon", ""),
            uninstall_string=a.get("uninstall_string", ""),
            quiet_uninstall_string=a.get("quiet_uninstall_string", ""),
            install_date=a["install_date"],
            estimated_size_bytes=a["estimated_size_bytes"],
            app_type=a["app_type"],
            health_status=a.get("health_status", "healthy"),
            health_notes=a.get("health_notes", ""),
            is_multiple_installation=a.get("is_multiple_installation", False),
            multiple_instance_group=a.get("multiple_instance_group", ""),
            supported_actions=a.get("supported_actions", ["open", "open_folder", "check_update", "uninstall"]),
            can_move=False,
            safety_note=a.get("safety_note", ""),
        )
        for a in summary["applications"]
    ]
    return ApplicationsResponse(
        applications=items,
        total_count=summary["total_count"],
        healthy_count=summary["healthy_count"],
        attention_count=summary["attention_count"],
        outdated_count=summary["outdated_count"],
        multiple_instances_count=summary["multiple_instances_count"],
    )


@router.post(
    "/{app_id}/action",
    response_model=ApplicationActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Execute supported management action for an application",
)
def handle_app_action(
    app_id: int,
    request: ApplicationActionRequest,
    db: Session = Depends(get_db),
) -> ApplicationActionResponse:
    """Executes safe open, open_folder, check_update, or confirmed vendor uninstall."""
    service = ApplicationInventoryService(db)
    try:
        res = service.execute_app_action(
            app_id=app_id,
            action=request.action,
            confirmed=request.confirmed,
        )
        return ApplicationActionResponse(
            success=res["success"],
            action=res["action"],
            message=res["message"],
            details=res.get("details"),
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except PermissionError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.error(f"Failed to execute {request.action} on app {app_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Action execution failed: {e}") from e
