"""Database models for file organization plans and plan entries."""

import datetime

from sqlalchemy import (
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.db.session import Base


class OrganizationPlan(Base):
    """Represents a generated organization plan for a scanned directory."""

    __tablename__ = "organization_plans"

    id = Column(String(36), primary_key=True, index=True)
    scan_id = Column(
        String(36),
        ForeignKey("scan_sessions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    root_path = Column(Text, nullable=False)
    status = Column(
        String(30), nullable=False, default="draft", index=True
    )  # draft, reviewed, approved, archived
    total_files = Column(Integer, nullable=False, default=0)
    suggested_files = Column(Integer, nullable=False, default=0)
    unchanged_files = Column(Integer, nullable=False, default=0)
    conflict_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)

    # Relationships
    scan = relationship("ScanSession")
    entries = relationship("OrganizationEntry", back_populates="plan", cascade="all, delete-orphan")
    executions = relationship(
        "PlanExecutionRecord", back_populates="plan", cascade="all, delete-orphan"
    )
    groups = relationship("OrganizationGroup", back_populates="plan", cascade="all, delete-orphan")


class OrganizationEntry(Base):
    """Represents an individual file's organization recommendation and review decision."""

    __tablename__ = "organization_entries"

    id = Column(Integer, primary_key=True, autoincrement=True)
    plan_id = Column(
        String(36),
        ForeignKey("organization_plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    scanned_file_id = Column(
        Integer,
        ForeignKey("scanned_files.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    original_path = Column(Text, nullable=False)
    proposed_path = Column(Text, nullable=False)
    category = Column(String(50), nullable=False, index=True)
    reason = Column(Text, nullable=False)
    confidence = Column(
        String(20), nullable=False, default="Medium", index=True
    )  # High, Medium, Low
    conflict_status = Column(String(50), nullable=False, default="no_conflict", index=True)
    review_status = Column(
        String(30), nullable=False, default="pending", index=True
    )  # pending, approved, rejected, keep_current, custom
    custom_destination = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)

    # Relationships
    plan = relationship("OrganizationPlan", back_populates="entries")
    scanned_file = relationship("ScannedFile")


# Indexes for querying, filtering by confidence, category, and review status
Index("idx_org_entries_plan_category", OrganizationEntry.plan_id, OrganizationEntry.category)
Index("idx_org_entries_plan_confidence", OrganizationEntry.plan_id, OrganizationEntry.confidence)
Index("idx_org_entries_plan_conflict", OrganizationEntry.conflict_status)
Index("idx_org_entries_plan_review", OrganizationEntry.plan_id, OrganizationEntry.review_status)


class PlanExecutionRecord(Base):
    """Audit log of executed file moves and rollbacks for an organization plan."""

    __tablename__ = "plan_executions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    plan_id = Column(
        String(36),
        ForeignKey("organization_plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    entry_id = Column(
        Integer,
        ForeignKey("organization_entries.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    source_path = Column(Text, nullable=False)
    target_path = Column(Text, nullable=False)
    status = Column(
        String(30), nullable=False, default="moved", index=True
    )  # moved, skipped, failed, reverted
    error_message = Column(Text, nullable=True)
    executed_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
    reverted_at = Column(DateTime, nullable=True)

    # Relationships
    plan = relationship("OrganizationPlan", back_populates="executions")
    entry = relationship("OrganizationEntry")


class OrganizationGroup(Base):
    """Represents a detected contextual relationship cluster within an organization plan."""

    __tablename__ = "organization_groups"

    id = Column(Integer, primary_key=True, autoincrement=True)
    plan_id = Column(
        String(36),
        ForeignKey("organization_plans.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    group_name = Column(String(100), nullable=False)
    group_type = Column(String(50), nullable=False, default="related_loose_files")
    confidence = Column(String(20), nullable=False, default="Medium")
    explanation = Column(Text, nullable=False)
    evidence = Column(Text, nullable=True)  # JSON-serialized list of evidence strings
    file_count = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)

    # Relationship
    plan = relationship("OrganizationPlan", back_populates="groups")


class EmbeddingCache(Base):
    """Local cache of semantic embedding vectors to prevent redundant model inference."""

    __tablename__ = "embedding_cache"

    id = Column(Integer, primary_key=True, autoincrement=True)
    normalized_text_hash = Column(String(64), primary_key=False, index=True, nullable=False)
    model_name = Column(String(100), nullable=False)
    dimension = Column(Integer, nullable=False, default=384)
    embedding_data = Column(Text, nullable=False)  # JSON-serialized vector
    created_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
