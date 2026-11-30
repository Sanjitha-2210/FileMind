"""API endpoints for Intelligent File Organization (Module 04)."""

import json
import math
import uuid
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import verify_auth_token
from app.db.session import get_db
from app.models.organization import (
    OrganizationEntry,
    OrganizationGroup,
    OrganizationPlan,
    PlanExecutionRecord,
)
from app.models.scan import ScannedFile, ScanSession
from app.schemas.organization import (
    BulkReviewRequest,
    ExecutePlanRequest,
    ExecutePlanResponse,
    ExecutionRecordItem,
    ModelStatusResponse,
    OrganizationEntryItem,
    OrganizationGroupItem,
    OrganizationPlanDetail,
    OrganizationPlanSummary,
    OrganizationPreviewResponse,
    PaginatedEntriesResponse,
    PlanAnalyzeRequest,
    PreviewFolderNode,
    UndoPlanResponse,
    UpdateEntryRequest,
)
from app.services.context.embedding_engine import embedding_engine
from app.services.context.ollama_service import ollama_service
from app.services.organization_conflicts import is_within_root
from app.services.organization_engine import organization_engine
from app.services.organization_executor import organization_executor

router = APIRouter()


@router.post(
    "/analyze",
    response_model=OrganizationPlanDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Generate an organization plan from a completed scan",
    dependencies=[Depends(verify_auth_token)],
)
async def analyze_scan(
    request: PlanAnalyzeRequest, db: Session = Depends(get_db)
) -> OrganizationPlanDetail:
    """Analyzes a completed scan session's inventory and persists organization recommendations."""
    scan = db.query(ScanSession).filter(ScanSession.id == request.scan_id).first()
    if not scan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan session not found.")

    if scan.status not in ("completed", "completed_with_errors"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Scan status is '{scan.status}'. Only completed scans can be organized.",
        )

    files = db.query(ScannedFile).filter(ScannedFile.scan_id == scan.id).all()
    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Selected scan contains no files to organize.",
        )

    plan_id = str(uuid.uuid4())
    root_p = Path(scan.root_path)

    seen_destinations: set[str] = set()
    suggested_count = 0
    unchanged_count = 0
    conflict_count = 0
    category_counts: dict[str, int] = {}
    confidence_counts: dict[str, int] = {"High": 0, "Medium": 0, "Low": 0}

    # Run multi-signal contextual analysis across collection
    cluster_groups, recs = organization_engine.analyze_scan_context(
        files, root_p, seen_destinations
    )

    new_entries: list[OrganizationEntry] = []
    now = datetime.now(UTC)

    for rec in recs:
        is_unchanged = rec.original_path.replace("\\", "/") == rec.proposed_path.replace("\\", "/")
        if is_unchanged:
            unchanged_count += 1
        else:
            suggested_count += 1

        if rec.conflict_status != "no_conflict":
            conflict_count += 1

        category_counts[rec.category] = category_counts.get(rec.category, 0) + 1
        confidence_counts[rec.confidence] = confidence_counts.get(rec.confidence, 0) + 1

        new_entries.append(
            OrganizationEntry(
                plan_id=plan_id,
                scanned_file_id=rec.scanned_file_id,
                original_path=rec.original_path,
                proposed_path=rec.proposed_path,
                category=rec.category,
                reason=rec.reason,
                confidence=rec.confidence,
                conflict_status=rec.conflict_status,
                review_status="pending",
                created_at=now,
                updated_at=now,
            )
        )

    # Persist organization plan
    plan = OrganizationPlan(
        id=plan_id,
        scan_id=scan.id,
        root_path=scan.root_path,
        status="draft",
        total_files=len(files),
        suggested_files=suggested_count,
        unchanged_files=unchanged_count,
        conflict_count=conflict_count,
        created_at=now,
        updated_at=now,
    )
    db.add(plan)
    db.flush()

    # Persist detected contextual relationship groups
    new_groups = [
        OrganizationGroup(
            plan_id=plan_id,
            group_name=grp.group_name,
            group_type=grp.group_type,
            confidence=grp.confidence,
            explanation=grp.explanation,
            evidence=json.dumps(grp.evidence),
            file_count=len(grp.file_ids),
            created_at=now,
        )
        for grp in cluster_groups
    ]
    if new_groups:
        db.add_all(new_groups)

    # Bulk add entries
    db.add_all(new_entries)
    db.commit()
    db.refresh(plan)

    return OrganizationPlanDetail(
        id=plan.id,
        scan_id=plan.scan_id,
        root_path=plan.root_path,
        status=plan.status,
        total_files=plan.total_files,
        suggested_files=plan.suggested_files,
        unchanged_files=plan.unchanged_files,
        conflict_count=plan.conflict_count,
        created_at=plan.created_at,
        updated_at=plan.updated_at,
        category_distribution=category_counts,
        confidence_distribution=confidence_counts,
    )


@router.get(
    "/plans",
    response_model=list[OrganizationPlanSummary],
    summary="List all organization plans",
    dependencies=[Depends(verify_auth_token)],
)
async def list_plans(
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> list[OrganizationPlanSummary]:
    """Retrieves list of past organization plans ordered by creation date."""
    plans = (
        db.query(OrganizationPlan).order_by(OrganizationPlan.created_at.desc()).limit(limit).all()
    )
    return [
        OrganizationPlanSummary(
            id=p.id,
            scan_id=p.scan_id,
            root_path=p.root_path,
            status=p.status,
            total_files=p.total_files,
            suggested_files=p.suggested_files,
            unchanged_files=p.unchanged_files,
            conflict_count=p.conflict_count,
            created_at=p.created_at,
            updated_at=p.updated_at,
        )
        for p in plans
    ]


@router.get(
    "/plans/{plan_id}",
    response_model=OrganizationPlanDetail,
    summary="Get plan details",
    dependencies=[Depends(verify_auth_token)],
)
async def get_plan(plan_id: str, db: Session = Depends(get_db)) -> OrganizationPlanDetail:
    """Retrieves metadata and aggregate statistics of a specific plan."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Organization plan not found."
        )

    cat_counts = dict(
        db.query(OrganizationEntry.category, func.count(OrganizationEntry.id))
        .filter(OrganizationEntry.plan_id == plan_id)
        .group_by(OrganizationEntry.category)
        .all()
    )
    conf_counts = dict(
        db.query(OrganizationEntry.confidence, func.count(OrganizationEntry.id))
        .filter(OrganizationEntry.plan_id == plan_id)
        .group_by(OrganizationEntry.confidence)
        .all()
    )

    return OrganizationPlanDetail(
        id=plan.id,
        scan_id=plan.scan_id,
        root_path=plan.root_path,
        status=plan.status,
        total_files=plan.total_files,
        suggested_files=plan.suggested_files,
        unchanged_files=plan.unchanged_files,
        conflict_count=plan.conflict_count,
        created_at=plan.created_at,
        updated_at=plan.updated_at,
        category_distribution=cat_counts,
        confidence_distribution=conf_counts,
    )


@router.get(
    "/plans/{plan_id}/entries",
    response_model=PaginatedEntriesResponse,
    summary="Retrieve paginated recommendations",
    dependencies=[Depends(verify_auth_token)],
)
async def get_plan_entries(
    plan_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    search: str | None = None,
    category: str | None = None,
    confidence: str | None = None,
    conflict_status: str | None = None,
    review_status: str | None = None,
    db: Session = Depends(get_db),
) -> PaginatedEntriesResponse:
    """Lists organization entries with filtering and search."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Organization plan not found."
        )

    query = db.query(OrganizationEntry).filter(OrganizationEntry.plan_id == plan_id)

    if search:
        query = query.filter(OrganizationEntry.original_path.ilike(f"%{search.strip()}%"))
    if category and category != "all":
        query = query.filter(OrganizationEntry.category == category)
    if confidence and confidence != "all":
        query = query.filter(OrganizationEntry.confidence == confidence)
    if conflict_status and conflict_status != "all":
        query = query.filter(OrganizationEntry.conflict_status == conflict_status)
    if review_status and review_status != "all":
        query = query.filter(OrganizationEntry.review_status == review_status)

    total = query.count()
    total_pages = max(1, math.ceil(total / page_size))
    items = (
        query.order_by(OrganizationEntry.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )

    return PaginatedEntriesResponse(
        plan_id=plan_id,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        items=[
            OrganizationEntryItem(
                id=e.id,
                plan_id=e.plan_id,
                scanned_file_id=e.scanned_file_id,
                original_path=e.original_path,
                proposed_path=e.custom_destination or e.proposed_path,
                category=e.category,
                reason=e.reason,
                confidence=e.confidence,
                conflict_status=e.conflict_status,
                review_status=e.review_status,
                custom_destination=e.custom_destination,
                created_at=e.created_at,
                updated_at=e.updated_at,
            )
            for e in items
        ],
    )


@router.get(
    "/plans/{plan_id}/preview",
    response_model=OrganizationPreviewResponse,
    summary="Before and after folder structure preview",
    dependencies=[Depends(verify_auth_token)],
)
async def get_plan_preview(
    plan_id: str, db: Session = Depends(get_db)
) -> OrganizationPreviewResponse:
    """Builds folder tree comparison representation between original and proposed structures."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Organization plan not found."
        )

    entries = db.query(OrganizationEntry).filter(OrganizationEntry.plan_id == plan_id).all()

    before_map: dict[str, list[str]] = {}
    after_map: dict[str, list[str]] = {}

    for e in entries:
        orig_p = Path(e.original_path)
        before_dir = str(orig_p.parent) if str(orig_p.parent) != "." else "Root"
        before_map.setdefault(before_dir, []).append(orig_p.name)

        final_dest = e.custom_destination or e.proposed_path
        after_p = Path(final_dest)
        after_dir = str(after_p.parent) if str(after_p.parent) != "." else "Root"
        after_map.setdefault(after_dir, []).append(after_p.name)

    before_tree = [
        PreviewFolderNode(name=folder, path=folder, file_count=len(flist), files=flist[:20])
        for folder, flist in sorted(before_map.items())
    ]
    after_tree = [
        PreviewFolderNode(name=folder, path=folder, file_count=len(flist), files=flist[:20])
        for folder, flist in sorted(after_map.items())
    ]

    return OrganizationPreviewResponse(
        plan_id=plan_id,
        root_path=plan.root_path,
        before_tree=before_tree,
        after_tree=after_tree,
    )


@router.patch(
    "/plans/{plan_id}/entries/{entry_id}",
    response_model=OrganizationEntryItem,
    summary="Update recommendation or custom destination",
    dependencies=[Depends(verify_auth_token)],
)
async def update_entry(
    plan_id: str,
    entry_id: int,
    request: UpdateEntryRequest,
    db: Session = Depends(get_db),
) -> OrganizationEntryItem:
    """Allows user to customize destination folder or adjust review decision."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    entry = (
        db.query(OrganizationEntry)
        .filter(OrganizationEntry.plan_id == plan_id, OrganizationEntry.id == entry_id)
        .first()
    )
    if not entry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Organization entry not found."
        )

    if request.review_status:
        entry.review_status = request.review_status

    if request.custom_destination is not None:
        custom_clean = request.custom_destination.strip()
        # Validate that custom destination does not escape the scan root
        root_p = Path(plan.root_path)
        proposed_full = root_p / Path(custom_clean)
        if not is_within_root(proposed_full, root_p):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Custom destination must remain inside the scan root directory.",
            )
        entry.custom_destination = custom_clean
        entry.review_status = "custom"

    entry.updated_at = datetime.now(UTC)
    db.commit()
    db.refresh(entry)

    return OrganizationEntryItem(
        id=entry.id,
        plan_id=entry.plan_id,
        scanned_file_id=entry.scanned_file_id,
        original_path=entry.original_path,
        proposed_path=entry.custom_destination or entry.proposed_path,
        category=entry.category,
        reason=entry.reason,
        confidence=entry.confidence,
        conflict_status=entry.conflict_status,
        review_status=entry.review_status,
        custom_destination=entry.custom_destination,
        created_at=entry.created_at,
        updated_at=entry.updated_at,
    )


@router.post(
    "/plans/{plan_id}/review",
    summary="Bulk update review decisions",
    dependencies=[Depends(verify_auth_token)],
)
async def bulk_review(
    plan_id: str,
    request: BulkReviewRequest,
    db: Session = Depends(get_db),
) -> dict[str, str | int]:
    """Batch updates review status for multiple entries."""
    valid_actions = {"approve", "reject", "keep_current"}
    if request.action not in valid_actions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Action must be one of {valid_actions}"
        )

    status_map = {
        "approve": "approved",
        "reject": "rejected",
        "keep_current": "keep_current",
    }
    new_status = status_map[request.action]

    updated = (
        db.query(OrganizationEntry)
        .filter(OrganizationEntry.plan_id == plan_id, OrganizationEntry.id.in_(request.entry_ids))
        .update(
            {"review_status": new_status, "updated_at": datetime.now(UTC)},
            synchronize_session=False,
        )
    )
    db.commit()

    return {"message": f"Updated {updated} entries to '{new_status}'", "count": updated}


@router.post(
    "/plans/{plan_id}/approve",
    summary="Approve organization plan recommendations and move files",
    dependencies=[Depends(verify_auth_token)],
)
async def approve_plan(
    plan_id: str,
    db: Session = Depends(get_db),
) -> dict[str, str | int]:
    """Approves plan recommendations and physically moves files on the local filesystem."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    plan.status = "approved"
    plan.updated_at = datetime.now(UTC)
    db.commit()

    # Automatically execute the physical file movements on disk
    exec_res = organization_executor.execute_plan(plan=plan, db=db, dry_run=False)

    return {
        "message": (
            f"Plan approved and executed. Moved {exec_res.moved_count} files into "
            "category folders. Undo is available."
        ),
        "status": exec_res.status,
        "moved_count": exec_res.moved_count,
        "failed_count": exec_res.failed_count,
        "skipped_count": exec_res.skipped_count,
    }


@router.post(
    "/plans/{plan_id}/archive",
    summary="Archive plan",
    dependencies=[Depends(verify_auth_token)],
)
async def archive_plan(plan_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    """Archives an organization plan."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    plan.status = "archived"
    plan.updated_at = datetime.now(UTC)
    db.commit()

    return {"message": "Plan archived", "status": "archived"}


@router.delete(
    "/plans/{plan_id}",
    summary="Delete organization plan",
    dependencies=[Depends(verify_auth_token)],
)
async def delete_plan(plan_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    """Deletes plan record and recommendations. Never modifies or touches actual files."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    db.delete(plan)
    db.commit()

    return {"message": "Organization plan deleted successfully. Source files remain untouched."}


@router.post(
    "/plans/{plan_id}/execute",
    response_model=ExecutePlanResponse,
    summary="Execute approved organization plan on the filesystem",
    dependencies=[Depends(verify_auth_token)],
)
async def execute_plan(
    plan_id: str,
    request: ExecutePlanRequest = ExecutePlanRequest(),
    db: Session = Depends(get_db),
) -> ExecutePlanResponse:
    """Executes the approved plan, moving physical files into recommended categories."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    return organization_executor.execute_plan(plan=plan, db=db, dry_run=request.dry_run)


@router.post(
    "/plans/{plan_id}/undo",
    response_model=UndoPlanResponse,
    summary="Undo and revert executed file movements",
    dependencies=[Depends(verify_auth_token)],
)
async def undo_plan(
    plan_id: str,
    db: Session = Depends(get_db),
) -> UndoPlanResponse:
    """Reverts moved files back to their exact original locations using the execution audit log."""
    plan = db.query(OrganizationPlan).filter(OrganizationPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found.")

    return organization_executor.undo_plan(plan=plan, db=db)


@router.get(
    "/plans/{plan_id}/executions",
    response_model=list[ExecutionRecordItem],
    summary="Get execution history for a plan",
    dependencies=[Depends(verify_auth_token)],
)
async def get_plan_executions(
    plan_id: str,
    db: Session = Depends(get_db),
) -> list[ExecutionRecordItem]:
    """Returns the list of executed moves and rollbacks for a specific plan."""
    records = (
        db.query(PlanExecutionRecord)
        .filter(PlanExecutionRecord.plan_id == plan_id)
        .order_by(PlanExecutionRecord.executed_at.asc())
        .all()
    )
    return [
        ExecutionRecordItem(
            id=r.id,
            plan_id=r.plan_id,
            entry_id=r.entry_id,
            source_path=r.source_path,
            target_path=r.target_path,
            status=r.status,
            error_message=r.error_message,
            executed_at=r.executed_at,
            reverted_at=r.reverted_at,
        )
        for r in records
    ]


@router.get(
    "/plans/{plan_id}/groups",
    response_model=list[OrganizationGroupItem],
    summary="Get detected contextual groups for a plan",
    dependencies=[Depends(verify_auth_token)],
)
async def get_plan_groups(
    plan_id: str,
    db: Session = Depends(get_db),
) -> list[OrganizationGroupItem]:
    """Returns detected context relationship clusters (e.g. project hierarchies, personal collections)."""
    groups = (
        db.query(OrganizationGroup)
        .filter(OrganizationGroup.plan_id == plan_id)
        .order_by(OrganizationGroup.created_at.asc())
        .all()
    )
    return [
        OrganizationGroupItem(
            id=g.id,
            plan_id=g.plan_id,
            group_name=g.group_name,
            group_type=g.group_type,
            confidence=g.confidence,
            explanation=g.explanation,
            evidence=json.loads(g.evidence) if g.evidence else [],
            file_count=g.file_count,
            created_at=g.created_at,
        )
        for g in groups
    ]


@router.get(
    "/model-status",
    response_model=ModelStatusResponse,
    summary="Get embedding engine and Ollama operational status",
    dependencies=[Depends(verify_auth_token)],
)
async def get_model_status() -> ModelStatusResponse:
    """Returns availability and diagnostics for local all-MiniLM-L6-v2 embedding model and Ollama."""
    ollama_health = await ollama_service.check_health()
    return ModelStatusResponse(
        embedding_model=embedding_engine.status,
        ollama=ollama_health,
    )
