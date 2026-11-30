"""Database models for Project Intelligence, Findings (Empty files/folders/artifacts), and Central Projects Organization."""

from datetime import datetime
from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import relationship

from app.db.session import Base


class ProjectRecord(Base):
    """Catalog of detected software and research projects."""

    __tablename__ = "project_records"

    id = Column(String(36), primary_key=True)
    scan_id = Column(String(36), nullable=True, index=True)
    name = Column(String(255), nullable=False, index=True)  # e.g. "TourEzy"
    root_path = Column(Text, nullable=False)
    project_type = Column(String(100), nullable=False, default="software_project")
    indicators_json = Column(Text, nullable=False, default="[]")  # e.g. ["package.json", "pyproject.toml"]
    status = Column(String(50), nullable=False, default="detected")  # detected, reviewed, organized
    central_target_path = Column(Text, nullable=True)  # e.g. "Projects/TourEzy"
    files_count = Column(Integer, nullable=False, default=0)
    folders_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow, onupdate=datetime.utcnow)

    findings = relationship("ProjectFinding", back_populates="project", cascade="all, delete-orphan")


class ProjectFinding(Base):
    """Hygiene finding inside a project: empty file, empty folder, or unwanted artifact."""

    __tablename__ = "project_findings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    project_id = Column(String(36), ForeignKey("project_records.id", ondelete="CASCADE"), nullable=False, index=True)
    finding_type = Column(String(50), nullable=False)  # empty_file, empty_folder, unwanted_artifact
    relative_path = Column(Text, nullable=False)  # e.g. "empty_file.txt", "unused_folder"
    absolute_path = Column(Text, nullable=False)
    size_bytes = Column(BigInteger, nullable=False, default=0)
    description = Column(String(255), nullable=False)  # e.g. "Empty file • 0 bytes", "Empty folder"
    status = Column(String(30), nullable=False, default="pending")  # pending, keep, deleted, moved
    action_taken_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    project = relationship("ProjectRecord", back_populates="findings")

    __table_args__ = (
        Index("idx_finding_type", "finding_type"),
        Index("idx_finding_status", "status"),
    )
