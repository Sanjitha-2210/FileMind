"""SQLAlchemy Base Model definition and model registry."""

from app.db.session import Base
from app.models.organization import (
    EmbeddingCache,
    OrganizationEntry,
    OrganizationGroup,
    OrganizationPlan,
    PlanExecutionRecord,
)
from app.models.scan import ScanError, ScannedFile, ScanSession
from app.models.project_intelligence import ProjectFinding, ProjectRecord
from app.models.system_management import (
    ApplicationInventory,
    ArchiveRecord,
    DiscoveredDrive,
    FileOperationJournal,
    StorageChangeEvent,
    StorageIndexEntry,
    StorageMonitorScope,
    StorageRecommendation,
)

__all__ = [
    "Base",
    "ScanSession",
    "ScannedFile",
    "ScanError",
    "OrganizationPlan",
    "OrganizationEntry",
    "PlanExecutionRecord",
    "OrganizationGroup",
    "EmbeddingCache",
    "DiscoveredDrive",
    "ApplicationInventory",
    "StorageRecommendation",
    "ArchiveRecord",
    "FileOperationJournal",
    "StorageMonitorScope",
    "StorageIndexEntry",
    "StorageChangeEvent",
    "ProjectRecord",
    "ProjectFinding",
]
