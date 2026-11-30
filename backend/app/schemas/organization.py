"""Pydantic schemas for Intelligent File Organization (Module 04)."""

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class PlanAnalyzeRequest(BaseModel):
    """Request to generate an organization plan for a completed scan."""

    scan_id: str = Field(..., description="ID of completed scan session to analyze")


class OrganizationEntryItem(BaseModel):
    """Details of a single organization recommendation entry."""

    id: int
    plan_id: str
    scanned_file_id: int
    original_path: str
    proposed_path: str
    category: str
    reason: str
    confidence: str
    conflict_status: str
    review_status: str
    custom_destination: str | None = None
    created_at: datetime
    updated_at: datetime


class OrganizationPlanSummary(BaseModel):
    """Metadata summary of an organization plan."""

    id: str
    scan_id: str
    root_path: str
    status: str
    total_files: int
    suggested_files: int
    unchanged_files: int
    conflict_count: int
    created_at: datetime
    updated_at: datetime


class OrganizationPlanDetail(OrganizationPlanSummary):
    """Detailed plan with top categories count."""

    category_distribution: dict[str, int] = {}
    confidence_distribution: dict[str, int] = {}


class PaginatedEntriesResponse(BaseModel):
    """Paginated list of organization entries with filtering metadata."""

    plan_id: str
    total: int
    page: int
    page_size: int
    total_pages: int
    items: list[OrganizationEntryItem]


class PreviewFolderNode(BaseModel):
    """Represents a folder node in a tree view."""

    name: str
    path: str
    file_count: int
    files: list[str] = []
    children: list[PreviewFolderNode] = []


class OrganizationPreviewResponse(BaseModel):
    """Before and After preview structure comparing current and proposed organization."""

    plan_id: str
    root_path: str
    before_tree: list[PreviewFolderNode]
    after_tree: list[PreviewFolderNode]


class UpdateEntryRequest(BaseModel):
    """Request to update review status or custom destination of an entry."""

    review_status: str | None = Field(
        None, description="pending, approved, rejected, keep_current, custom"
    )
    custom_destination: str | None = Field(
        None, description="Custom relative destination path inside scan root"
    )


class BulkReviewRequest(BaseModel):
    """Request to batch approve or reject recommendations."""

    entry_ids: list[int] = Field(..., description="List of entry IDs to update")
    action: str = Field(..., description="approve, reject, or keep_current")


class ExecutePlanRequest(BaseModel):
    """Request to execute an organization plan."""

    dry_run: bool = Field(False, description="Simulate filesystem execution without moving files")


class ExecutionRecordItem(BaseModel):
    """Log record of an individual file movement or rollback."""

    id: int
    plan_id: str
    entry_id: int
    source_path: str
    target_path: str
    status: str
    error_message: str | None = None
    executed_at: datetime
    reverted_at: datetime | None = None


class ExecutePlanResponse(BaseModel):
    """Result of executing an organization plan."""

    plan_id: str
    status: str
    dry_run: bool
    total_eligible: int
    moved_count: int
    skipped_count: int
    failed_count: int
    message: str
    records: list[ExecutionRecordItem] = []


class UndoPlanResponse(BaseModel):
    """Result of reverting an executed organization plan."""

    plan_id: str
    status: str
    total_reverted: int
    failed_revert_count: int
    message: str


class OrganizationGroupItem(BaseModel):
    """Represents a detected contextual group."""

    id: int
    plan_id: str
    group_name: str
    group_type: str
    confidence: str
    explanation: str
    evidence: list[str] = []
    file_count: int
    created_at: datetime


class ModelStatusResponse(BaseModel):
    """Operational health and availability of local ML and Ollama models."""

    embedding_model: dict[str, Any]
    ollama: dict[str, Any]
