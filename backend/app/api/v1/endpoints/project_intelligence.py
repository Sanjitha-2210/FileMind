"""Project Intelligence endpoints."""

import logging

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.project_intelligence import (
    BatchOrganizeRequest,
    BatchOrganizeResponse,
    FindingActionRequest,
    FindingActionResponse,
    OrganizationPlanResponse,
    ProjectInspectRequest,
    ProjectItem,
    ProjectOrganizeRequest,
    ProjectOrganizeResponse,
    ProjectsListResponse,
    ProjectsSummaryResponse,
    ProjectStructureResponse,
    UndoOrganizeResponse,
)
from app.services.context.project_intelligence_service import ProjectIntelligenceService

logger = logging.getLogger(__name__)

router = APIRouter()


@router.get("", response_model=ProjectsListResponse)
def get_projects(db: Session = Depends(get_db)):
    """List all detected projects and their findings."""
    service = ProjectIntelligenceService(db)
    return service.list_projects()


@router.get("/summary", response_model=ProjectsSummaryResponse)
def get_projects_summary(db: Session = Depends(get_db)):
    """Get high-level project metrics: total found, need review, organization suggestions."""
    service = ProjectIntelligenceService(db)
    return service.get_projects_summary()


@router.post("/discover", response_model=ProjectsListResponse)
def discover_projects(db: Session = Depends(get_db)):
    """Automatically scan laptop drives and user folders to discover software projects."""
    service = ProjectIntelligenceService(db)
    try:
        service.discover_system_projects()
        return service.list_projects()
    except Exception as e:
        logger.error(f"Failed to discover projects: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/inspect", response_model=ProjectItem)
def inspect_project(request: ProjectInspectRequest, db: Session = Depends(get_db)):
    """Inspect a project directory for empty files, empty folders, and unwanted artifacts."""
    service = ProjectIntelligenceService(db)
    try:
        return service.inspect_project(request.root_path, request.scan_id)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.error(f"Failed to inspect project: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.get("/{project_id}/structure", response_model=ProjectStructureResponse)
def get_project_structure(project_id: str, db: Session = Depends(get_db)):
    """Get project tree structure and items requiring attention for Screen 2 (Project Details)."""
    service = ProjectIntelligenceService(db)
    try:
        return service.get_project_structure(project_id)
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except Exception as e:
        logger.error(f"Failed to get project structure for {project_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/findings/{finding_id}/action", response_model=FindingActionResponse)
def handle_finding_action(
    finding_id: int,
    request: FindingActionRequest,
    db: Session = Depends(get_db),
):
    """Execute Keep, Delete, or Move action for a specific project finding."""
    service = ProjectIntelligenceService(db)
    try:
        return service.execute_finding_action(
            finding_id=finding_id,
            action=request.action,
            target_move_dir=request.target_move_dir,
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        logger.error(f"Action failed on finding {finding_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.get("/organization/proposals", response_model=OrganizationPlanResponse)
def get_organization_proposals(
    central_dir: str | None = Query(None, description="Optional custom central Projects folder"),
    db: Session = Depends(get_db),
):
    """Retrieve proposed moves for Screen 3: Project Organization Page."""
    service = ProjectIntelligenceService(db)
    return service.get_organization_plan(central_dir)


@router.post("/organization/batch-apply", response_model=BatchOrganizeResponse)
def apply_batch_organization(
    request: BatchOrganizeRequest,
    db: Session = Depends(get_db),
):
    """Execute moving projects into the central Projects folder with structures preserved."""
    service = ProjectIntelligenceService(db)
    try:
        return service.execute_batch_organization(
            central_projects_dir=request.central_directory,
            project_ids=request.project_ids,
        )
    except Exception as e:
        logger.error(f"Batch organization failed: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/organization/undo", response_model=UndoOrganizeResponse)
def undo_organization(db: Session = Depends(get_db)):
    """1-Click Undo to restore moved projects back to their previous locations."""
    service = ProjectIntelligenceService(db)
    try:
        return service.undo_organization()
    except Exception as e:
        logger.error(f"Failed to undo organization: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e


@router.post("/{project_id}/organize", response_model=ProjectOrganizeResponse)
def organize_project(
    project_id: str,
    request: ProjectOrganizeRequest,
    db: Session = Depends(get_db),
):
    """Organize an entire project root under a central Projects folder while strictly preserving all internal structures."""
    service = ProjectIntelligenceService(db)
    try:
        return service.organize_project_root(
            project_id=project_id,
            central_projects_dir=request.central_projects_dir,
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except FileExistsError as e:
        raise HTTPException(status_code=409, detail=str(e)) from e
    except Exception as e:
        logger.error(f"Failed to organize project {project_id}: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=str(e)) from e
