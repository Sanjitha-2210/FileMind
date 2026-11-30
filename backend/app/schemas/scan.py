"""Pydantic schemas for filesystem scanning."""

from datetime import datetime

from pydantic import BaseModel, Field


class ScanStartRequest(BaseModel):
    """Request payload to initiate a new filesystem scan."""

    root_path: str = Field(
        ..., min_length=1, description="Absolute canonical directory path on the local filesystem"
    )


class ScanStartResponse(BaseModel):
    """Response payload when a scan is accepted."""

    scan_id: str
    status: str
    root_path: str
    directory_name: str
    message: str


class ScanStatusResponse(BaseModel):
    """Live status and real-time counter metrics for a scan session."""

    scan_id: str
    status: str
    root_path: str
    started_at: datetime
    completed_at: datetime | None = None
    duration_seconds: float | None = None
    total_files: int
    total_directories: int
    total_size_bytes: int
    error_count: int


class ScannedFileItem(BaseModel):
    """Metadata item for a single scanned file."""

    id: int
    scan_id: str
    name: str
    extension: str
    file_type: str
    size_bytes: int
    created_at: datetime | None = None
    modified_at: datetime | None = None
    accessed_at: datetime | None = None
    relative_path: str
    parent_path: str
    is_hidden: bool
    is_readonly: bool
    is_symlink: bool
    scan_status: str


class ScanFilesResponse(BaseModel):
    """Paginated list of scanned files."""

    scan_id: str
    total: int
    page: int
    page_size: int
    items: list[ScannedFileItem]


class CategoryBreakdownItem(BaseModel):
    """Category aggregate count and storage footprint."""

    category: str
    count: int
    total_size_bytes: int


class ScanSummaryResponse(BaseModel):
    """Comprehensive summary of a completed scan."""

    scan_id: str
    root_path: str
    status: str
    started_at: datetime
    completed_at: datetime | None = None
    total_files: int
    total_directories: int
    total_size_bytes: int
    error_count: int
    categories: list[CategoryBreakdownItem]


class ScanErrorItem(BaseModel):
    """Error encountered during file scanning."""

    id: int
    relative_path: str
    error_type: str
    message: str
    occurred_at: datetime


class ScanErrorsResponse(BaseModel):
    """List of errors recorded for a scan session."""

    scan_id: str
    total_errors: int
    errors: list[ScanErrorItem]


class ScanSessionItem(BaseModel):
    """Overview item for scan session history."""

    id: str
    root_path: str
    status: str
    started_at: datetime
    completed_at: datetime | None = None
    total_files: int
    total_directories: int
    total_size_bytes: int
    error_count: int


class ScanListResponse(BaseModel):
    """List of all local scan sessions."""

    total: int
    scans: list[ScanSessionItem]
