"""Pydantic schemas for Project Folder Intelligence, Hygiene Findings, and Whole-System Organization."""

from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field


class ProjectFindingItem(BaseModel):
    id: int
    project_id: str
    finding_type: Literal["empty_file", "empty_folder", "unwanted_artifact"]
    relative_path: str
    absolute_path: str
    size_bytes: int
    description: str
    status: Literal["pending", "keep", "deleted", "moved"]
    action_taken_at: datetime | None = None
    created_at: datetime


class ProjectTreeNode(BaseModel):
    name: str
    relative_path: str
    is_dir: bool
    size_bytes: int = 0
    is_empty: bool = False
    is_unwanted: bool = False
    status: str = "normal"  # normal, empty, unwanted
    children: list["ProjectTreeNode"] = []


class ProjectStructureResponse(BaseModel):
    project_id: str
    project_name: str
    root_path: str
    project_type: str
    files_count: int
    folders_count: int
    findings_count: int
    findings: list[ProjectFindingItem] = []
    tree: ProjectTreeNode


class ProjectItem(BaseModel):
    id: str
    name: str
    root_path: str
    project_type: str
    indicators: list[str]
    status: str
    central_target_path: str | None = None
    files_count: int = 0
    folders_count: int = 0
    is_in_main_folder: bool = False
    pending_findings_count: int = 0
    total_findings_count: int = 0
    findings: list[ProjectFindingItem] = []
    created_at: datetime


class ProjectsSummaryResponse(BaseModel):
    total_projects: int
    need_review_count: int
    organization_suggestions_count: int
    main_folder_path: str
    projects: list[ProjectItem]


class ProjectsListResponse(BaseModel):
    projects: list[ProjectItem]
    total_projects: int


class ProjectInspectRequest(BaseModel):
    root_path: str = Field(..., description="Root folder of project or scan to inspect")
    scan_id: str | None = Field(None, description="Optional scan session ID")


class FindingActionRequest(BaseModel):
    action: Literal["keep", "delete", "move"] = Field(..., description="Action to perform on finding")
    target_move_dir: str | None = Field(None, description="Destination folder if action is 'move'")


class FindingActionResponse(BaseModel):
    finding_id: int
    action: str
    status: str
    message: str


class OrganizationProposalItem(BaseModel):
    project_id: str
    name: str
    source_path: str
    destination_path: str
    structure_preserved: bool = True
    files_count: int = 0
    folders_count: int = 0
    status: str = "pending"  # pending, organized, error


class OrganizationPlanResponse(BaseModel):
    central_directory: str
    total_proposals: int
    proposals: list[OrganizationProposalItem]


class BatchOrganizeRequest(BaseModel):
    central_directory: str | None = Field(None, description="Target parent folder (defaults to main Projects folder)")
    project_ids: list[str] | None = Field(None, description="Specific project IDs to organize (None for all outside main)")


class BatchOrganizeResponse(BaseModel):
    organized_count: int
    destination_directory: str
    results: list[dict]
    message: str


class UndoOrganizeResponse(BaseModel):
    success: bool
    reverted_count: int
    message: str


class ProjectOrganizeRequest(BaseModel):
    central_projects_dir: str | None = Field(
        None, description="Target parent folder (e.g. 'C:\\Projects' or 'Projects'). Preserves internal structure."
    )


class ProjectOrganizeResponse(BaseModel):
    project_id: str
    project_name: str
    source_path: str
    destination_path: str
    status: str
    message: str
