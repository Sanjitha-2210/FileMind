"""SQLAlchemy models for Module 05: Whole-System Discovery, Applications, Storage & Archives."""

from datetime import datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    Index,
    Integer,
    String,
    Text,
)

from app.db.session import Base


class DiscoveredDrive(Base):
    """Dynamically discovered Windows storage volume."""

    __tablename__ = "discovered_drives"

    id = Column(String(36), primary_key=True)  # e.g. drive letter or UUID
    drive_letter = Column(String(10), unique=True, nullable=False, index=True)  # e.g. "C:", "D:"
    volume_name = Column(String(100), nullable=False, default="")  # e.g. "OS", "Data"
    drive_type = Column(
        String(30), nullable=False, default="FIXED"
    )  # FIXED, REMOVABLE, CDROM, etc.
    filesystem = Column(String(30), nullable=False, default="NTFS")  # NTFS, FAT32, exFAT
    total_bytes = Column(BigInteger, nullable=False, default=0)
    used_bytes = Column(BigInteger, nullable=False, default=0)
    free_bytes = Column(BigInteger, nullable=False, default=0)
    is_accessible = Column(Boolean, nullable=False, default=True)
    is_system_drive = Column(Boolean, nullable=False, default=False)
    discovered_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    last_scanned_at = Column(DateTime, nullable=True)


class ApplicationInventory(Base):
    """Installed and portable software inventory discovered via Windows Registry & filesystem."""

    __tablename__ = "application_inventory"

    id = Column(Integer, primary_key=True, autoincrement=True)
    name = Column(String(255), nullable=False, index=True)
    publisher = Column(String(255), nullable=False, default="")
    version = Column(String(100), nullable=False, default="")
    latest_version = Column(String(100), nullable=False, default="")
    is_outdated = Column(Boolean, nullable=False, default=False)
    install_location = Column(Text, nullable=False, default="")
    executable_path = Column(Text, nullable=False, default="")
    display_icon = Column(Text, nullable=False, default="")
    uninstall_string = Column(Text, nullable=False, default="")
    quiet_uninstall_string = Column(Text, nullable=False, default="")
    install_date = Column(String(50), nullable=False, default="")
    estimated_size_bytes = Column(BigInteger, nullable=False, default=0)
    app_type = Column(
        String(50), nullable=False, default="installed_system"
    )  # installed_system, msstore, package_manager, portable, application_specific
    health_status = Column(
        String(50), nullable=False, default="healthy"
    )  # healthy, attention_needed, missing_path, missing_executable, outdated
    health_notes = Column(Text, nullable=False, default="")
    is_multiple_installation = Column(Boolean, nullable=False, default=False)
    multiple_instance_group = Column(String(100), nullable=False, default="")
    can_move = Column(
        Boolean, nullable=False, default=False
    )  # ALWAYS False for installed Program Files apps!
    safety_note = Column(Text, nullable=False, default="")
    discovered_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class StorageRecommendation(Base):
    """Storage optimization and space recovery opportunity."""

    __tablename__ = "storage_recommendations"

    id = Column(Integer, primary_key=True, autoincrement=True)
    drive_letter = Column(String(10), nullable=False, index=True)
    target_path = Column(Text, nullable=False)
    recommendation_type = Column(
        String(50), nullable=False, index=True
    )  # old_installer, large_file, large_folder, archive_candidate, redundant_download
    description = Column(Text, nullable=False)
    size_bytes = Column(BigInteger, nullable=False, default=0)
    risk_level = Column(String(20), nullable=False, default="Low")  # Low, Medium, High
    action_type = Column(
        String(50), nullable=False, default="review"
    )  # review, archive, move, clean
    status = Column(String(30), nullable=False, default="pending")  # pending, dismissed, actioned
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class ArchiveRecord(Base):
    """Record of compressed projects or cold files with integrity hashes."""

    __tablename__ = "archive_records"

    id = Column(String(36), primary_key=True)
    name = Column(String(255), nullable=False)
    source_path = Column(Text, nullable=False)
    archive_path = Column(Text, nullable=False)
    original_size_bytes = Column(BigInteger, nullable=False, default=0)
    archive_size_bytes = Column(BigInteger, nullable=False, default=0)
    compression_ratio = Column(String(20), nullable=False, default="0%")
    checksum_sha256 = Column(String(64), nullable=False)
    is_verified = Column(Boolean, nullable=False, default=False)
    status = Column(String(30), nullable=False, default="created")  # created, restored, deleted
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    restored_at = Column(DateTime, nullable=True)


class FileOperationJournal(Base):
    """Audit journal of file moves, copies, and archives supporting verification and recovery."""

    __tablename__ = "file_operation_journal"

    id = Column(Integer, primary_key=True, autoincrement=True)
    operation_type = Column(
        String(50), nullable=False
    )  # same_volume_rename, cross_volume_copy_verify, archive_create, archive_restore
    source_path = Column(Text, nullable=False)
    destination_path = Column(Text, nullable=False)
    source_checksum = Column(String(64), nullable=True)
    destination_checksum = Column(String(64), nullable=True)
    status = Column(
        String(30), nullable=False, default="pending"
    )  # pending, completed, failed, reverted
    error_message = Column(Text, nullable=True)
    executed_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    reverted_at = Column(DateTime, nullable=True)

    __table_args__ = (
        Index("idx_journal_status", "status"),
        Index("idx_journal_op", "operation_type"),
    )


class StorageMonitorScope(Base):
    """Monitored volume or directory scope for event-driven storage intelligence."""

    __tablename__ = "storage_monitor_scopes"

    id = Column(Integer, primary_key=True, autoincrement=True)
    drive_letter = Column(String(10), nullable=False, index=True)
    target_path = Column(Text, nullable=False, unique=True)
    scope_type = Column(String(30), nullable=False, default="drive")  # drive, directory
    baseline_status = Column(
        String(30), nullable=False, default="not_started"
    )  # not_started, running, completed, failed
    monitoring_status = Column(
        String(30), nullable=False, default="active"
    )  # idle, active, paused, error, reconciling
    total_files_indexed = Column(Integer, nullable=False, default=0)
    total_bytes_indexed = Column(BigInteger, nullable=False, default=0)
    new_duplicates_count = Column(Integer, nullable=False, default=0)
    new_empty_count = Column(Integer, nullable=False, default=0)
    new_large_count = Column(Integer, nullable=False, default=0)
    last_baseline_at = Column(DateTime, nullable=True)
    last_reconciled_at = Column(DateTime, nullable=True)
    last_event_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow)


class StorageIndexEntry(Base):
    """Persistent indexed file entity with cached metadata, duplicate groups, and classifications."""

    __tablename__ = "storage_index_entries"

    id = Column(Integer, primary_key=True, autoincrement=True)
    canonical_path = Column(Text, nullable=False, unique=True, index=True)
    drive_letter = Column(String(10), nullable=False, index=True)
    name = Column(String(255), nullable=False, index=True)
    extension = Column(String(50), nullable=False, default="")
    file_type = Column(String(50), nullable=False, default="Other")
    size_bytes = Column(BigInteger, nullable=False, default=0, index=True)
    created_time = Column(DateTime, nullable=True)
    modified_time = Column(DateTime, nullable=True, index=True)
    is_directory = Column(Boolean, nullable=False, default=False)
    is_empty = Column(Boolean, nullable=False, default=False)
    is_large = Column(Boolean, nullable=False, default=False)
    is_unwanted = Column(Boolean, nullable=False, default=False)
    is_archive_candidate = Column(Boolean, nullable=False, default=False)
    is_project_file = Column(Boolean, nullable=False, default=False)
    is_protected = Column(Boolean, nullable=False, default=False)
    content_hash = Column(String(64), nullable=True, index=True)  # SHA-256
    duplicate_group = Column(String(64), nullable=True, index=True)
    status = Column(String(20), nullable=False, default="active", index=True)  # active, deleted
    last_analyzed_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    updated_at = Column(DateTime, nullable=False, default=datetime.utcnow)

    __table_args__ = (
        Index("idx_storage_index_drive_status", "drive_letter", "status"),
        Index("idx_storage_index_drive_size", "drive_letter", "size_bytes"),
        Index("idx_storage_index_hash_dup", "content_hash", "duplicate_group"),
    )


class StorageChangeEvent(Base):
    """Persistent queue and audit log of detected filesystem changes."""

    __tablename__ = "storage_change_events"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scope_id = Column(Integer, nullable=True, index=True)
    event_type = Column(
        String(30), nullable=False
    )  # created, modified, deleted, renamed, dir_created, dir_deleted, dir_renamed
    path = Column(Text, nullable=False)
    old_path = Column(Text, nullable=True)  # Populated for renamed events
    file_size = Column(BigInteger, nullable=False, default=0)
    status = Column(String(20), nullable=False, default="pending", index=True)  # pending, processed, failed, skipped
    details = Column(Text, nullable=True)
    occurred_at = Column(DateTime, nullable=False, default=datetime.utcnow)
    processed_at = Column(DateTime, nullable=True)
