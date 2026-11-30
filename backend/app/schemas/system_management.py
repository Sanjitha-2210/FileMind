"""Pydantic schemas for Module 05: Whole-System Discovery, Applications, Storage & Archives."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class DriveInfoItem(BaseModel):
    id: str
    drive_letter: str
    volume_name: str
    drive_type: str
    filesystem: str
    total_bytes: int
    used_bytes: int
    free_bytes: int
    available_bytes: int = 0
    used_percent: float
    is_accessible: bool
    is_system_drive: bool
    status: str = "active"
    last_scanned_at: datetime | None = None
    last_refreshed_at: datetime | None = None


class DrivesListResponse(BaseModel):
    drives: list[DriveInfoItem]
    total_drives: int
    system_drive: str


class ScanPolicyInfo(BaseModel):
    protected_system_paths: list[str]
    skip_reparse_points: bool
    skip_recycle_bin: bool
    allowed_scan_roots: list[str]
    description: str


class DriveScanRequest(BaseModel):
    drive_letter: str = Field(..., description="Drive to scan, e.g. 'C:' or 'D:'")
    apply_system_policy: bool = Field(
        True, description="Skip protected system locations like Windows, System Volume Info"
    )
    incremental: bool = Field(False, description="Scan only modified files since last session")


class ApplicationItem(BaseModel):
    id: int
    name: str
    publisher: str
    version: str
    latest_version: str = ""
    is_outdated: bool = False
    install_location: str
    executable_path: str = ""
    display_icon: str = ""
    uninstall_string: str = ""
    quiet_uninstall_string: str = ""
    install_date: str
    estimated_size_bytes: int
    app_type: str = "installed_system"
    health_status: str = "healthy"
    health_notes: str = ""
    is_multiple_installation: bool = False
    multiple_instance_group: str = ""
    supported_actions: list[str] = ["open", "open_folder", "check_update", "uninstall"]
    can_move: bool = False
    safety_note: str = ""


class ApplicationsResponse(BaseModel):
    applications: list[ApplicationItem]
    total_count: int
    healthy_count: int = 0
    attention_count: int = 0
    outdated_count: int = 0
    multiple_instances_count: int = 0


class ApplicationActionRequest(BaseModel):
    action: str = Field(..., description="Action: 'open', 'open_folder', 'check_update', 'uninstall'")
    confirmed: bool = Field(False, description="Explicit confirmation required for uninstallation")


class ApplicationActionResponse(BaseModel):
    success: bool
    action: str
    message: str
    details: dict[str, str | int | bool] | None = None


class LargeFileItem(BaseModel):
    name: str
    path: str
    size_bytes: int
    category: str
    last_modified: datetime


class StorageAnalyticsResponse(BaseModel):
    drive_letter: str
    total_bytes: int
    used_bytes: int
    free_bytes: int
    duplicate_bytes: int = 0
    duplicate_files_count: int = 0
    potentially_unwanted_bytes: int = 0
    potentially_unwanted_count: int = 0
    empty_files_count: int = 0
    empty_folders_count: int = 0
    large_files_count: int = 0
    archive_candidates_count: int = 0
    archive_candidates_bytes: int = 0
    category_distribution: dict[str, int]
    largest_files: list[LargeFileItem]
    potential_savings_bytes: int = 0
    confirmed_reclaimable_bytes: int = 0
    baseline_status: str = "not_started"
    monitoring_status: str = "idle"
    total_indexed: int = 0
    new_duplicates_detected: int = 0
    new_empty_detected: int = 0
    new_large_detected: int = 0
    last_reconciled_at: datetime | None = None
    last_baseline_at: datetime | None = None


class StorageMonitorStatusResponse(BaseModel):
    drive_letter: str
    target_path: str
    baseline_status: str
    monitoring_status: str
    total_files_indexed: int
    total_bytes_indexed: int
    new_duplicates_count: int
    new_empty_count: int
    new_large_count: int
    last_baseline_at: datetime | None = None
    last_reconciled_at: datetime | None = None
    is_watcher_active: bool


class StorageMonitorActionRequest(BaseModel):
    drive_letter: str = "C:"
    target_path: str | None = None


class StorageMonitorActionResponse(BaseModel):
    success: bool
    action: str
    message: str
    details: dict[str, Any] | None = None


class StorageRecommendationItem(BaseModel):
    id: int
    drive_letter: str
    target_path: str
    recommendation_type: str
    description: str
    size_bytes: int
    risk_level: str
    action_type: str
    status: str
    created_at: datetime


class StorageRecommendationsResponse(BaseModel):
    recommendations: list[StorageRecommendationItem]
    total_reclaimable_bytes: int


class StorageCleanupRequest(BaseModel):
    recommendation_ids: list[int] = Field(default_factory=list, description="IDs of recommendations to clean")
    paths: list[str] = Field(default_factory=list, description="Explicit file paths to safely delete")
    clean_temp_files: bool = Field(False, description="Whether to purge safe Windows temporary files older than 1h")
    confirmed: bool = Field(True, description="Explicit user confirmation required")


class StorageCleanupResponse(BaseModel):
    success: bool
    bytes_reclaimed: int
    files_deleted_count: int
    message: str
    cleaned_items: list[str] = Field(default_factory=list)


class ArchiveCreateRequest(BaseModel):
    source_path: str = Field(..., description="Absolute path of directory or files to archive")
    archive_name: str = Field(..., description="Name of the output zip file")
    delete_source_after: bool = Field(
        False,
        description="Whether to delete source files after verification (requires confirmation)",
    )


class ArchiveItem(BaseModel):
    id: str
    name: str
    source_path: str
    archive_path: str
    original_size_bytes: int
    archive_size_bytes: int
    compression_ratio: str
    checksum_sha256: str
    is_verified: bool
    status: str
    created_at: datetime
    restored_at: datetime | None = None


class ArchivesListResponse(BaseModel):
    archives: list[ArchiveItem]
    total_count: int


class FileOperationJournalItem(BaseModel):
    id: int
    operation_type: str
    source_path: str
    destination_path: str
    source_checksum: str | None = None
    destination_checksum: str | None = None
    status: str
    error_message: str | None = None
    executed_at: datetime
    reverted_at: datetime | None = None


class JournalListResponse(BaseModel):
    operations: list[FileOperationJournalItem]
    total_count: int


class CategoryFileItem(BaseModel):
    id: int
    name: str
    canonical_path: str
    size_bytes: int
    extension: str
    file_type: str
    modified_time: datetime | None = None
    is_directory: bool = False
    is_empty: bool = False
    is_large: bool = False
    is_unwanted: bool = False
    is_archive_candidate: bool = False
    is_protected: bool = False
    is_project_file: bool = False
    duplicate_group: str | None = None
    status: str = "active"


class CategoryFilesResponse(BaseModel):
    category: str
    drive_letter: str
    total_count: int
    total_bytes: int
    files: list[CategoryFileItem]


class StorageKeepRequest(BaseModel):
    paths: list[str] = Field(..., description="File paths to preserve and omit from cleanup")
    drive_letter: str | None = None


class StorageKeepResponse(BaseModel):
    success: bool
    count_kept: int
    message: str
    kept_items: list[str] = Field(default_factory=list)
