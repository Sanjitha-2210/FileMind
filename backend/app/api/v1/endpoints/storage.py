"""API endpoints for Storage Analytics, Archive Management, and Operations Journal."""

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.core.security import verify_auth_token
from app.db.session import SessionLocal
from app.models.system_management import StorageMonitorScope
from app.schemas.system_management import (
    ArchiveCreateRequest,
    ArchiveItem,
    ArchivesListResponse,
    CategoryFilesResponse,
    FileOperationJournalItem,
    JournalListResponse,
    LargeFileItem,
    StorageAnalyticsResponse,
    StorageCleanupRequest,
    StorageCleanupResponse,
    StorageKeepRequest,
    StorageKeepResponse,
    StorageMonitorActionRequest,
    StorageMonitorActionResponse,
    StorageMonitorStatusResponse,
    StorageRecommendationItem,
    StorageRecommendationsResponse,
)
from app.services.archive_service import archive_service
from app.services.drive_service import drive_service
from app.services.incremental_storage import (
    filesystem_monitor,
    incremental_storage_service,
)
from app.services.safe_file_operations import safe_file_ops
from app.services.storage_analysis import storage_analysis_service

router = APIRouter()


@router.get(
    "/analytics",
    response_model=StorageAnalyticsResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Get storage distribution and largest files footprint",
)
def get_storage_analytics(
    drive: str | None = Query(None, description="Drive letter, e.g. 'C:' or 'D:'"),
) -> StorageAnalyticsResponse:
    """Calculates live storage breakdown, category distribution, and top space-consuming files."""
    target_drive = (drive or drive_service.system_drive).upper()
    if not target_drive.endswith(":"):
        target_drive += ":"

    # Try fast incremental analytics first
    data = incremental_storage_service.get_incremental_analytics(target_drive)
    if data.get("total_indexed", 0) == 0:
        # Fallback to legacy scanned file storage analysis if baseline has not yet run
        legacy_data = storage_analysis_service.get_storage_analytics(target_drive)
        # Merge drive telemetry
        data.update({
            "duplicate_bytes": legacy_data.get("duplicate_bytes", 0),
            "duplicate_files_count": legacy_data.get("duplicate_files_count", 0),
            "potentially_unwanted_bytes": legacy_data.get("potentially_unwanted_bytes", 0),
            "potentially_unwanted_count": legacy_data.get("potentially_unwanted_count", 0),
            "empty_files_count": legacy_data.get("empty_files_count", 0),
            "empty_folders_count": legacy_data.get("empty_folders_count", 0),
            "large_files_count": legacy_data.get("large_files_count", 0),
            "archive_candidates_count": legacy_data.get("archive_candidates_count", 0),
            "archive_candidates_bytes": legacy_data.get("archive_candidates_bytes", 0),
            "category_distribution": legacy_data.get("category_distribution", {}),
            "largest_files": legacy_data.get("largest_files", []),
            "potential_savings_bytes": legacy_data.get("potential_savings_bytes", 0),
        })

    return StorageAnalyticsResponse(
        drive_letter=data["drive_letter"],
        total_bytes=data["total_bytes"],
        used_bytes=data["used_bytes"],
        free_bytes=data["free_bytes"],
        duplicate_bytes=data.get("duplicate_bytes", 0),
        duplicate_files_count=data.get("duplicate_files_count", 0),
        potentially_unwanted_bytes=data.get("potentially_unwanted_bytes", 0),
        potentially_unwanted_count=data.get("potentially_unwanted_count", 0),
        empty_files_count=data.get("empty_files_count", 0),
        empty_folders_count=data.get("empty_folders_count", 0),
        large_files_count=data.get("large_files_count", 0),
        archive_candidates_count=data.get("archive_candidates_count", 0),
        archive_candidates_bytes=data.get("archive_candidates_bytes", 0),
        category_distribution=data.get("category_distribution", {}),
        largest_files=[LargeFileItem(**f) for f in data.get("largest_files", [])],
        potential_savings_bytes=data.get("potential_savings_bytes", 0),
        confirmed_reclaimable_bytes=data.get("confirmed_reclaimable_bytes", 0),
        baseline_status=data.get("baseline_status", "not_started"),
        monitoring_status=data.get("monitoring_status", "idle"),
        total_indexed=data.get("total_indexed", 0),
        new_duplicates_detected=data.get("new_duplicates_detected", 0),
        new_empty_detected=data.get("new_empty_detected", 0),
        new_large_detected=data.get("new_large_detected", 0),
        last_reconciled_at=data.get("last_reconciled_at"),
        last_baseline_at=data.get("last_baseline_at"),
    )


@router.get(
    "/monitor/status",
    response_model=StorageMonitorStatusResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Get continuous filesystem monitoring and baseline status",
)
def get_monitor_status(
    drive: str | None = Query(None, description="Drive letter, e.g. 'C:' or 'D:'"),
) -> StorageMonitorStatusResponse:
    """Returns monitoring state, indexed counts, and background watcher health."""
    target_drive = (drive or drive_service.system_drive).upper()
    if not target_drive.endswith(":"):
        target_drive += ":"

    scope = incremental_storage_service.get_or_create_scope(target_drive)
    is_active = filesystem_monitor.is_active(target_drive)

    return StorageMonitorStatusResponse(
        drive_letter=scope.drive_letter,
        target_path=scope.target_path,
        baseline_status=scope.baseline_status,
        monitoring_status="active" if is_active else scope.monitoring_status,
        total_files_indexed=scope.total_files_indexed,
        total_bytes_indexed=scope.total_bytes_indexed,
        new_duplicates_count=scope.new_duplicates_count,
        new_empty_count=scope.new_empty_count,
        new_large_count=scope.new_large_count,
        last_baseline_at=scope.last_baseline_at,
        last_reconciled_at=scope.last_reconciled_at,
        is_watcher_active=is_active,
    )


@router.post(
    "/monitor/baseline",
    response_model=StorageMonitorActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Run or rebuild initial persistent storage baseline",
)
def run_baseline(request: StorageMonitorActionRequest) -> StorageMonitorActionResponse:
    """Builds an initial persistent baseline for the scope."""
    scope = incremental_storage_service.get_or_create_scope(
        request.drive_letter, request.target_path
    )
    res = incremental_storage_service.build_baseline(scope.id)
    if not res.get("success"):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Baseline scan failed: {res.get('error', 'Unknown error')}",
        )

    # Start continuous watcher on completion
    filesystem_monitor.start_monitoring(scope.drive_letter, scope.target_path)

    return StorageMonitorActionResponse(
        success=True,
        action="baseline",
        message=f"Baseline established for {scope.drive_letter} ({res.get('total_files', 0)} files indexed).",
        details=res,
    )


@router.post(
    "/monitor/start",
    response_model=StorageMonitorActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Start continuous filesystem monitoring",
)
def start_monitoring(request: StorageMonitorActionRequest) -> StorageMonitorActionResponse:
    """Starts background filesystem watcher on the drive."""
    scope = incremental_storage_service.get_or_create_scope(
        request.drive_letter, request.target_path
    )
    started = filesystem_monitor.start_monitoring(scope.drive_letter, scope.target_path)
    return StorageMonitorActionResponse(
        success=started,
        action="start",
        message=f"Continuous filesystem monitoring started for {scope.drive_letter}.",
    )


@router.post(
    "/monitor/pause",
    response_model=StorageMonitorActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Pause continuous filesystem monitoring",
)
def pause_monitoring(request: StorageMonitorActionRequest) -> StorageMonitorActionResponse:
    """Pauses event processing for the drive."""
    paused = filesystem_monitor.pause_monitoring(request.drive_letter)
    return StorageMonitorActionResponse(
        success=paused,
        action="pause",
        message=f"Monitoring paused for {request.drive_letter}.",
    )


@router.post(
    "/monitor/resume",
    response_model=StorageMonitorActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Resume continuous filesystem monitoring",
)
def resume_monitoring(request: StorageMonitorActionRequest) -> StorageMonitorActionResponse:
    """Resumes event processing for the drive."""
    resumed = filesystem_monitor.resume_monitoring(request.drive_letter)
    return StorageMonitorActionResponse(
        success=resumed,
        action="resume",
        message=f"Monitoring resumed for {request.drive_letter}.",
    )


@router.post(
    "/monitor/reconcile",
    response_model=StorageMonitorActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Reconcile storage index against actual filesystem",
)
def reconcile_storage(request: StorageMonitorActionRequest) -> StorageMonitorActionResponse:
    """Performs fast metadata reconciliation for missed filesystem events."""
    scope = incremental_storage_service.get_or_create_scope(
        request.drive_letter, request.target_path
    )
    res = incremental_storage_service.reconcile_scope(scope.id)
    if not res.get("success"):
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Reconciliation failed: {res.get('error')}",
        )
    return StorageMonitorActionResponse(
        success=True,
        action="reconcile",
        message=f"Reconciliation completed for {scope.drive_letter}.",
        details=res,
    )


@router.post(
    "/monitor/reset-badges",
    response_model=StorageMonitorActionResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Reset newly detected change badge counters",
)
def reset_monitor_badges(request: StorageMonitorActionRequest) -> StorageMonitorActionResponse:
    """Clears badge counters for new duplicates, empty items, and large files."""
    scope = incremental_storage_service.get_or_create_scope(request.drive_letter)
    scope.new_duplicates_count = 0
    scope.new_empty_count = 0
    scope.new_large_count = 0
    db = SessionLocal()
    try:
        db_scope = db.query(StorageMonitorScope).filter(StorageMonitorScope.id == scope.id).first()
        if db_scope:
            db_scope.new_duplicates_count = 0
            db_scope.new_empty_count = 0
            db_scope.new_large_count = 0
            db.commit()
    finally:
        db.close()
    return StorageMonitorActionResponse(
        success=True,
        action="reset_badges",
        message="Change badges reset.",
    )


@router.get(
    "/recommendations",
    response_model=StorageRecommendationsResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Get storage space cleanup and archive recommendations",
)
def get_storage_recommendations(
    drive: str | None = Query(None, description="Drive letter, e.g. 'C:' or 'D:'"),
) -> StorageRecommendationsResponse:
    """Produces human-reviewed recommendations for obsolete installers and large candidate assets."""
    target_drive = drive or "C:"
    recs = storage_analysis_service.generate_recommendations(target_drive)
    items = [StorageRecommendationItem(**r) for r in recs]
    total_reclaimable = sum(r["size_bytes"] for r in recs)
    return StorageRecommendationsResponse(
        recommendations=items,
        total_reclaimable_bytes=total_reclaimable,
    )


@router.post(
    "/cleanup",
    response_model=StorageCleanupResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Execute safe, confirmed storage cleanup and reclamation",
)
def execute_storage_cleanup(request: StorageCleanupRequest) -> StorageCleanupResponse:
    """Safely cleans approved items and purgeable temporary caches with audit journaling."""
    if not request.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit user confirmation is mandatory to execute storage cleanup.",
        )
    try:
        res = storage_analysis_service.execute_cleanup(
            recommendation_ids=request.recommendation_ids,
            paths=request.paths,
            clean_temp_files=request.clean_temp_files,
            confirmed=request.confirmed,
        )
        return StorageCleanupResponse(
            success=res["success"],
            bytes_reclaimed=res["bytes_reclaimed"],
            files_deleted_count=res["files_deleted_count"],
            message=res["message"],
            cleaned_items=res.get("cleaned_items", []),
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Storage cleanup failed: {e}",
        ) from e


@router.post(
    "/archive",
    response_model=ArchiveItem,
    dependencies=[Depends(verify_auth_token)],
    status_code=status.HTTP_201_CREATED,
    summary="Create verified ZIP archive for project or file",
)
def create_archive(request: ArchiveCreateRequest) -> ArchiveItem:
    """Creates a verified compressed ZIP archive with SHA-256 integrity validation."""
    try:
        res = archive_service.create_archive(
            source_path_str=request.source_path,
            archive_name=request.archive_name,
            delete_source_after=request.delete_source_after,
        )
        return ArchiveItem(**res)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to create archive: {e}",
        ) from e


@router.post(
    "/archive/{archive_id}/restore",
    dependencies=[Depends(verify_auth_token)],
    summary="Restore archive back to original or target location",
)
def restore_archive(archive_id: str, target_dir: str | None = None) -> dict[str, str]:
    """Restores files from a verified ZIP archive."""
    try:
        return archive_service.restore_archive(archive_id, target_dir)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Failed to restore archive: {e}",
        ) from e


@router.get(
    "/archives",
    response_model=ArchivesListResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="List all created archives",
)
def list_archives() -> ArchivesListResponse:
    """Retrieves history of all created archives with verification status."""
    rows = archive_service.list_archives()
    return ArchivesListResponse(
        archives=[ArchiveItem(**r) for r in rows],
        total_count=len(rows),
    )


@router.get(
    "/journal",
    response_model=JournalListResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="List file operation audit journal",
)
def list_journal(limit: int = Query(50, ge=1, le=200)) -> JournalListResponse:
    """Returns operation journal records for moves, copies, and archives."""
    rows = safe_file_ops.list_journal(limit=limit)
    return JournalListResponse(
        operations=[FileOperationJournalItem(**r) for r in rows],
        total_count=len(rows),
    )


@router.post(
    "/journal/{journal_id}/rollback",
    dependencies=[Depends(verify_auth_token)],
    summary="Rollback a recorded file operation",
)
def rollback_operation(journal_id: int) -> dict[str, str | bool]:
    """Reverts a previously completed move operation."""
    success, message = safe_file_ops.rollback_operation(journal_id)
    if not success:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)
    return {"success": True, "message": message}


@router.get(
    "/category-files",
    response_model=CategoryFilesResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Get indexed files for a specific category or storage classification",
)
def get_category_files(
    category: str = Query(..., description="Category name (e.g. Images, Documents, Duplicates, Empty Items, Unnecessary Files, Large Assets, Archive Candidates)"),
    drive: str | None = Query(None, description="Target drive, e.g. C:"),
    limit: int = Query(200, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    search: str | None = Query(None, description="Optional name search filter"),
) -> CategoryFilesResponse:
    """Returns actual files belonging to a specific storage category with multi-selection metadata."""
    target_drive = (drive or drive_service.system_drive).upper()
    if not target_drive.endswith(":"):
        target_drive += ":"

    search_val = search if isinstance(search, str) else None
    limit_val = limit if isinstance(limit, int) else 200
    offset_val = offset if isinstance(offset, int) else 0

    result = incremental_storage_service.get_files_by_category(
        category=category,
        drive_letter=target_drive,
        limit=limit_val,
        offset=offset_val,
        search=search_val,
    )
    return CategoryFilesResponse(**result)


@router.post(
    "/keep",
    response_model=StorageKeepResponse,
    dependencies=[Depends(verify_auth_token)],
    summary="Mark selected files as explicitly kept, clearing duplicate/unwanted flags and saving to journal",
)
def keep_files(request: StorageKeepRequest) -> StorageKeepResponse:
    """Preserves selected files, dismissing cleanup recommendations and logging to journal."""
    target_drive = (request.drive_letter or drive_service.system_drive).upper()
    if not target_drive.endswith(":"):
        target_drive += ":"

    res = incremental_storage_service.keep_files(
        paths=request.paths,
        drive_letter=target_drive,
    )
    return StorageKeepResponse(**res)
