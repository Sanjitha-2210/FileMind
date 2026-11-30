"""Filesystem scanner endpoints."""

import concurrent.futures
import logging
import uuid
from datetime import UTC, datetime
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import verify_auth_token
from app.db.session import get_db
from app.models.scan import ScanError, ScannedFile, ScanSession
from app.schemas.scan import (
    CategoryBreakdownItem,
    ScanErrorsResponse,
    ScanFilesResponse,
    ScanListResponse,
    ScannedFileItem,
    ScanSessionItem,
    ScanStartRequest,
    ScanStartResponse,
    ScanStatusResponse,
    ScanSummaryResponse,
)
from app.services.file_scanner import file_scanner_service

logger = logging.getLogger(__name__)
router = APIRouter()

# Thread pool for non-blocking background scanner execution
executor = concurrent.futures.ThreadPoolExecutor(
    max_workers=4, thread_name_prefix="filemind-scanner"
)


@router.post(
    "",
    response_model=ScanStartResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start a new filesystem scan",
    dependencies=[Depends(verify_auth_token)],
)
async def start_scan(request: ScanStartRequest, db: Session = Depends(get_db)) -> ScanStartResponse:
    """Validates user-selected directory and initiates an asynchronous scan session."""
    raw_path = request.root_path.strip()

    try:
        resolved_path = Path(raw_path).resolve(strict=True)
    except FileNotFoundError as err:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Specified folder does not exist."
        ) from err
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid folder path: {e}"
        ) from e

    if not resolved_path.is_dir():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail="Selected target is not a directory."
        )

    scan_id = str(uuid.uuid4())
    new_session = ScanSession(
        id=scan_id,
        root_path=str(resolved_path),
        status="pending",
        started_at=datetime.now(UTC),
    )
    db.add(new_session)
    db.commit()

    file_scanner_service.register_scan(scan_id)
    executor.submit(file_scanner_service.scan_directory, scan_id, str(resolved_path))

    return ScanStartResponse(
        scan_id=scan_id,
        status="pending",
        root_path=str(resolved_path),
        directory_name=resolved_path.name or str(resolved_path),
        message="Scan initiated safely in background worker thread.",
    )


@router.get(
    "/{scan_id}/status",
    response_model=ScanStatusResponse,
    summary="Get scan session status and progress",
    dependencies=[Depends(verify_auth_token)],
)
async def get_scan_status(scan_id: str, db: Session = Depends(get_db)) -> ScanStatusResponse:
    """Returns real-time progress metrics for a given scan ID."""
    session = db.query(ScanSession).filter(ScanSession.id == scan_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan session not found.")

    duration_seconds = None
    if session.completed_at and session.started_at:
        duration_seconds = max(0.0, (session.completed_at - session.started_at).total_seconds())

    return ScanStatusResponse(
        scan_id=session.id,
        status=session.status,
        root_path=session.root_path,
        started_at=session.started_at,
        completed_at=session.completed_at,
        duration_seconds=duration_seconds,
        total_files=session.total_files,
        total_directories=session.total_directories,
        total_size_bytes=session.total_size_bytes,
        error_count=session.error_count,
    )


@router.get(
    "/{scan_id}/files",
    response_model=ScanFilesResponse,
    summary="Retrieve paginated scanned files",
    dependencies=[Depends(verify_auth_token)],
)
async def get_scanned_files(
    scan_id: str,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    search: str | None = None,
    file_type: str | None = None,
    sort_by: str = Query("name", pattern="^(name|size|modified)$"),
    sort_order: str = Query("asc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
) -> ScanFilesResponse:
    """Returns paginated, searchable, and filtered files belonging to a scan."""
    session = db.query(ScanSession).filter(ScanSession.id == scan_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan session not found.")

    query = db.query(ScannedFile).filter(ScannedFile.scan_id == scan_id)

    if search:
        query = query.filter(ScannedFile.name.ilike(f"%{search}%"))

    if file_type and file_type.lower() != "all":
        query = query.filter(ScannedFile.file_type == file_type)

    # Sorting
    sort_col = ScannedFile.name
    if sort_by == "size":
        sort_col = ScannedFile.size_bytes
    elif sort_by == "modified":
        sort_col = ScannedFile.modified_at

    query = query.order_by(sort_col.desc() if sort_order == "desc" else sort_col.asc())

    total = query.count()
    items = query.offset((page - 1) * page_size).limit(page_size).all()

    return ScanFilesResponse(
        scan_id=scan_id,
        total=total,
        page=page,
        page_size=page_size,
        items=[
            ScannedFileItem(
                id=f.id,
                scan_id=f.scan_id,
                name=f.name,
                extension=f.extension,
                file_type=f.file_type,
                size_bytes=f.size_bytes,
                created_at=f.created_at,
                modified_at=f.modified_at,
                accessed_at=f.accessed_at,
                relative_path=f.relative_path,
                parent_path=f.parent_path,
                is_hidden=f.is_hidden,
                is_readonly=f.is_readonly,
                is_symlink=f.is_symlink,
                scan_status=f.scan_status,
            )
            for f in items
        ],
    )


@router.get(
    "/{scan_id}/summary",
    response_model=ScanSummaryResponse,
    summary="Get scan category breakdown and totals",
    dependencies=[Depends(verify_auth_token)],
)
async def get_scan_summary(scan_id: str, db: Session = Depends(get_db)) -> ScanSummaryResponse:
    """Returns category storage distribution and statistics."""
    session = db.query(ScanSession).filter(ScanSession.id == scan_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan session not found.")

    category_rows = (
        db.query(
            ScannedFile.file_type,
            func.count(ScannedFile.id).label("count"),
            func.coalesce(func.sum(ScannedFile.size_bytes), 0).label("total_size"),
        )
        .filter(ScannedFile.scan_id == scan_id)
        .group_by(ScannedFile.file_type)
        .all()
    )

    categories = [
        CategoryBreakdownItem(
            category=row[0],
            count=row[1],
            total_size_bytes=int(row[2]),
        )
        for row in category_rows
    ]

    return ScanSummaryResponse(
        scan_id=session.id,
        root_path=session.root_path,
        status=session.status,
        started_at=session.started_at,
        completed_at=session.completed_at,
        total_files=session.total_files,
        total_directories=session.total_directories,
        total_size_bytes=session.total_size_bytes,
        error_count=session.error_count,
        categories=categories,
    )


@router.post(
    "/{scan_id}/cancel",
    summary="Cancel active scan",
    dependencies=[Depends(verify_auth_token)],
)
async def cancel_scan(scan_id: str, db: Session = Depends(get_db)) -> dict[str, str]:
    """Signals an active scan worker to gracefully halt traversal."""
    session = db.query(ScanSession).filter(ScanSession.id == scan_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan session not found.")

    if session.status in ("completed", "cancelled", "failed"):
        return {"message": f"Scan is already {session.status}."}

    file_scanner_service.cancel_scan(scan_id)
    session.status = "cancelled"
    session.completed_at = datetime.now(UTC)
    db.commit()

    return {"message": "Scan cancellation signal registered."}


@router.get(
    "",
    response_model=ScanListResponse,
    summary="List historical scan sessions",
    dependencies=[Depends(verify_auth_token)],
)
async def list_scans(db: Session = Depends(get_db)) -> ScanListResponse:
    """Returns historical scan sessions ordered by start time descending."""
    sessions = db.query(ScanSession).order_by(ScanSession.started_at.desc()).limit(50).all()
    return ScanListResponse(
        total=len(sessions),
        scans=[
            ScanSessionItem(
                id=s.id,
                root_path=s.root_path,
                status=s.status,
                started_at=s.started_at,
                completed_at=s.completed_at,
                total_files=s.total_files,
                total_directories=s.total_directories,
                total_size_bytes=s.total_size_bytes,
                error_count=s.error_count,
            )
            for s in sessions
        ],
    )


@router.get(
    "/{scan_id}/errors",
    response_model=ScanErrorsResponse,
    summary="Get scan error items",
    dependencies=[Depends(verify_auth_token)],
)
async def get_scan_errors(scan_id: str, db: Session = Depends(get_db)) -> ScanErrorsResponse:
    """Returns access/permission error items encountered during the scan."""
    session = db.query(ScanSession).filter(ScanSession.id == scan_id).first()
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scan session not found.")

    errors = db.query(ScanError).filter(ScanError.scan_id == scan_id).all()
    return ScanErrorsResponse(
        scan_id=scan_id,
        total_errors=len(errors),
        errors=[
            {
                "id": e.id,
                "relative_path": e.relative_path,
                "error_type": e.error_type,
                "message": e.message,
                "occurred_at": e.occurred_at,
            }
            for e in errors
        ],
    )
