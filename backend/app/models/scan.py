"""Database models for scans, scanned files, and scan errors."""

import datetime

from sqlalchemy import (
    Boolean,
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


class ScanSession(Base):
    """Represents a discrete filesystem scan session."""

    __tablename__ = "scan_sessions"

    id = Column(String(36), primary_key=True, index=True)
    root_path = Column(Text, nullable=False)
    status = Column(String(30), nullable=False, default="pending", index=True)
    started_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    total_files = Column(Integer, nullable=False, default=0)
    total_directories = Column(Integer, nullable=False, default=0)
    total_size_bytes = Column(Integer, nullable=False, default=0)
    error_count = Column(Integer, nullable=False, default=0)

    # Relationships
    files = relationship("ScannedFile", back_populates="scan", cascade="all, delete-orphan")
    errors = relationship("ScanError", back_populates="scan", cascade="all, delete-orphan")


class ScannedFile(Base):
    """Represents metadata of a scanned file within a scan session."""

    __tablename__ = "scanned_files"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scan_id = Column(
        String(36), ForeignKey("scan_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name = Column(String(255), nullable=False, index=True)
    extension = Column(String(50), nullable=False, index=True)
    file_type = Column(String(50), nullable=False, index=True)
    size_bytes = Column(Integer, nullable=False, default=0)
    created_at = Column(DateTime, nullable=True)
    modified_at = Column(DateTime, nullable=True)
    accessed_at = Column(DateTime, nullable=True)
    relative_path = Column(Text, nullable=False)
    parent_path = Column(Text, nullable=False)
    is_hidden = Column(Boolean, nullable=False, default=False)
    is_readonly = Column(Boolean, nullable=False, default=False)
    is_symlink = Column(Boolean, nullable=False, default=False)
    scan_status = Column(String(20), nullable=False, default="ok")

    # Relationship
    scan = relationship("ScanSession", back_populates="files")


class ScanError(Base):
    """Represents an encountered error during scanning."""

    __tablename__ = "scan_errors"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scan_id = Column(
        String(36), ForeignKey("scan_sessions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    relative_path = Column(Text, nullable=False)
    error_type = Column(String(100), nullable=False)
    message = Column(Text, nullable=False)
    occurred_at = Column(DateTime, nullable=False, default=datetime.datetime.utcnow)

    # Relationship
    scan = relationship("ScanSession", back_populates="errors")


# Indexes for high-speed queries, pagination and filtering
Index("idx_scanned_files_scan_type", ScannedFile.scan_id, ScannedFile.file_type)
Index("idx_scanned_files_scan_name", ScannedFile.scan_id, ScannedFile.name)
Index("idx_scanned_files_scan_size", ScannedFile.scan_id, ScannedFile.size_bytes)
