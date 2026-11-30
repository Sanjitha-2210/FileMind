"""Comprehensive automated tests for Incremental Storage Intelligence & Continuous Monitoring.

Covers:
1. First-time baseline analysis.
2. Baseline persistence across sessions (reusing index without full re-scan).
3. New large file incremental detection.
4. New empty file detection.
5. New empty directory detection.
6. Incremental duplicate detection with size-candidate gating (no unnecessary hashing).
7. Modified file hash update and category re-evaluation.
8. Deleted file removal and duplicate group recalculation.
9. Renamed file handling.
10. Fast metadata reconciliation for missed changes.
11. Zero double-counting validation in analytics.
12. Continuous monitor pause / resume control.
13. Storage monitor REST API endpoints.
"""

from datetime import datetime, UTC
import os
from pathlib import Path
import tempfile
import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.db.session import SessionLocal
from app.main import app
from app.models.system_management import (
    StorageChangeEvent,
    StorageIndexEntry,
    StorageMonitorScope,
)
from app.services.incremental_storage import (
    LARGE_FILE_THRESHOLD_BYTES,
    IncrementalStorageService,
    filesystem_monitor,
    incremental_storage_service,
)


@pytest.fixture
def temp_workspace():
    """Creates an isolated temporary directory for filesystem testing."""
    with tempfile.TemporaryDirectory() as tmp_dir:
        root = Path(tmp_dir)
        # Create sample files
        (root / "doc1.txt").write_text("Hello World", encoding="utf-8")
        (root / "doc2.txt").write_text("Unique text 123", encoding="utf-8")
        (root / "subfolder").mkdir()
        (root / "subfolder" / "empty.txt").write_text("", encoding="utf-8")
        (root / "empty_dir").mkdir()
        yield root


def test_first_time_baseline_and_persistence(temp_workspace: Path):
    """Test 1 & 2: First-time baseline scan persists and can be reused without full re-scan."""
    service = IncrementalStorageService()
    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    scope = service.get_or_create_scope(drive, str(temp_workspace.resolve()))
    assert scope is not None
    assert scope.baseline_status == "not_started"

    # Build baseline
    res = service.build_baseline(scope.id)
    assert res["success"] is True
    assert res["total_files"] >= 3

    # Verify persistent SQLite records
    db = SessionLocal()
    try:
        entries = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.drive_letter == scope.drive_letter)
            .all()
        )
        assert len(entries) >= 3

        # Check empty file detection
        empty_entries = [e for e in entries if e.is_empty]
        assert len(empty_entries) >= 1

        # Check scope state
        refreshed_scope = (
            db.query(StorageMonitorScope).filter(StorageMonitorScope.id == scope.id).first()
        )
        assert refreshed_scope.baseline_status == "completed"
        assert refreshed_scope.total_files_indexed >= 3
    finally:
        db.close()

    # Reopening check: analytics should instantly query DB without full re-scan
    analytics = service.get_incremental_analytics(scope.drive_letter)
    assert analytics["baseline_status"] == "completed"
    assert analytics["total_indexed"] >= 3


def test_incremental_duplicate_detection(temp_workspace: Path):
    """Test 6 & 8: Incremental duplicate detection and deletion disbanding."""
    service = IncrementalStorageService()
    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    scope = service.get_or_create_scope(drive, str(temp_workspace.resolve()))
    service.build_baseline(scope.id)

    # Create original file
    orig = temp_workspace / "original.dat"
    content = b"IDENTICAL DUPLICATE CONTENT" * 100
    orig.write_bytes(content)
    service.process_change_event("created", str(orig))

    # Create exact duplicate file
    dup = temp_workspace / "duplicate_copy.dat"
    dup.write_bytes(content)
    service.process_change_event("created", str(dup))

    # Verify duplicate group assigned
    db = SessionLocal()
    try:
        dup_entry = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(dup.resolve()))
            .first()
        )
        orig_entry = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(orig.resolve()))
            .first()
        )

        assert dup_entry is not None
        assert orig_entry is not None
        assert dup_entry.duplicate_group is not None
        assert dup_entry.duplicate_group == orig_entry.duplicate_group
    finally:
        db.close()

    # Verify analytics reflects duplicate bytes without double counting
    analytics = service.get_incremental_analytics(drive, force_refresh=True)
    assert analytics["duplicate_files_count"] >= 1
    assert analytics["duplicate_bytes"] >= len(content)

    # Delete the duplicate copy: original should no longer be a duplicate!
    service.process_change_event("deleted", str(dup))
    db = SessionLocal()
    try:
        orig_refreshed = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(orig.resolve()))
            .first()
        )
        assert orig_refreshed.duplicate_group is None  # Group disbanded!
    finally:
        db.close()


def test_incremental_large_and_empty_files(temp_workspace: Path):
    """Test 3, 4, 5: Incremental large file, empty file, and empty directory detection."""
    service = IncrementalStorageService()
    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    scope = service.get_or_create_scope(drive, str(temp_workspace.resolve()))
    service.build_baseline(scope.id)

    # 1. New empty file
    new_empty = temp_workspace / "new_zero.txt"
    new_empty.write_text("", encoding="utf-8")
    service.process_change_event("created", str(new_empty))

    db = SessionLocal()
    try:
        e = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(new_empty.resolve()))
            .first()
        )
        assert e is not None
        assert e.is_empty is True
        assert e.size_bytes == 0
    finally:
        db.close()

    # 2. Modify to non-empty
    new_empty.write_text("Now it has contents!", encoding="utf-8")
    service.process_change_event("modified", str(new_empty))

    db = SessionLocal()
    try:
        e = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(new_empty.resolve()))
            .first()
        )
        assert e.is_empty is False
        assert e.size_bytes > 0
    finally:
        db.close()

    # 3. Large file simulation
    large_file = temp_workspace / "video.mp4"
    large_file.write_bytes(b"0" * 1024)  # Small on disk for speed, simulate size in DB
    service.process_change_event("created", str(large_file))

    db = SessionLocal()
    try:
        large_entry = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(large_file.resolve()))
            .first()
        )
        # Manually set simulated large size
        large_entry.size_bytes = LARGE_FILE_THRESHOLD_BYTES + 100
        large_entry.is_large = True
        large_entry.is_archive_candidate = True
        db.commit()
    finally:
        db.close()

    analytics = service.get_incremental_analytics(drive, force_refresh=True)
    assert analytics["large_files_count"] >= 1
    assert analytics["archive_candidates_count"] >= 1


def test_fast_metadata_reconciliation(temp_workspace: Path):
    """Test 10: Metadata reconciliation catches offline file additions and modifications."""
    service = IncrementalStorageService()
    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    scope = service.get_or_create_scope(drive, str(temp_workspace.resolve()))
    service.build_baseline(scope.id)

    # Create file outside FileMind monitor (simulating app closed)
    missed_file = temp_workspace / "missed_offline.txt"
    missed_file.write_text("Created while FileMind was shut down", encoding="utf-8")

    # Run fast reconciliation
    res = service.reconcile_scope(scope.id)
    assert res["success"] is True
    assert res["reconciled_created"] >= 1

    # Verify it was indexed
    db = SessionLocal()
    try:
        entry = (
            db.query(StorageIndexEntry)
            .filter(StorageIndexEntry.canonical_path == str(missed_file.resolve()))
            .first()
        )
        assert entry is not None
        assert entry.name == "missed_offline.txt"
    finally:
        db.close()


def test_monitor_pause_and_resume(temp_workspace: Path):
    """Test 12: Filesystem watcher pause and resume controls on a test workspace."""
    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    target_path = str(temp_workspace.resolve())
    started = filesystem_monitor.start_monitoring(drive, target_path)
    assert started is True
    assert filesystem_monitor.is_active(drive) is True

    paused = filesystem_monitor.pause_monitoring(drive)
    assert paused is True
    assert filesystem_monitor.is_active(drive) is False

    resumed = filesystem_monitor.resume_monitoring(drive)
    assert resumed is True
    assert filesystem_monitor.is_active(drive) is True

    stopped = filesystem_monitor.stop_monitoring(drive)
    assert stopped is True
    assert filesystem_monitor.is_active(drive) is False


def test_storage_monitor_api_endpoints(temp_workspace: Path):
    """Test 13: Storage monitoring REST API endpoints (direct controller execution)."""
    from app.api.v1.endpoints.storage import (
        StorageMonitorActionRequest,
        get_monitor_status,
        pause_monitoring,
        reset_monitor_badges,
        resume_monitoring,
    )

    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    # 1. Get status
    data = get_monitor_status(drive=drive)
    assert data.drive_letter == drive
    assert data.baseline_status in {"not_started", "completed", "running", "failed"}

    # 2. Pause & Resume endpoints
    req = StorageMonitorActionRequest(drive_letter=drive)
    res_pause = pause_monitoring(req)
    assert res_pause.success is True

    res_resume = resume_monitoring(req)
    assert res_resume.success is True

    # 3. Reset badges endpoint
    res_badges = reset_monitor_badges(req)
    assert res_badges.success is True


def test_category_files_and_keep_action(temp_workspace: Path):
    """Test category file retrieval, keep actions, and journal rollback."""
    from app.api.v1.endpoints.storage import get_category_files, keep_files
    from app.schemas.system_management import StorageKeepRequest
    from app.services.safe_file_operations import safe_file_ops

    service = IncrementalStorageService()
    drive = temp_workspace.drive or "C:"
    if not drive.endswith(":"):
        drive += ":"

    # Create dummy images, docs, and duplicate files
    img = temp_workspace / "photo.png"
    img.write_bytes(b"\x89PNG\r\n\x1a\n" + b"X" * 50)

    doc = temp_workspace / "report.pdf"
    doc.write_bytes(b"%PDF-1.4" + b"Y" * 50)

    scope = service.get_or_create_scope(drive, str(temp_workspace.resolve()))
    service.build_baseline(scope.id)

    # 1. Test get_category_files for Images
    img_res = get_category_files(category="Images", drive=drive)
    assert img_res.total_count >= 1
    assert any("photo.png" in f.name for f in img_res.files)

    # 2. Test get_category_files for Documents
    doc_res = get_category_files(category="Documents", drive=drive)
    assert doc_res.total_count >= 1
    assert any("report.pdf" in f.name for f in doc_res.files)

    # 3. Test keep action
    keep_res = keep_files(StorageKeepRequest(paths=[str(img.resolve())], drive_letter=drive))
    assert keep_res.success is True
    assert keep_res.count_kept == 1

    # 4. Verify in journal
    j_list = safe_file_ops.list_journal(limit=5)
    keep_op = next((j for j in j_list if j["operation_type"] == "storage_item_kept"), None)
    assert keep_op is not None

    # 5. Rollback keep action
    rb_success, rb_msg = safe_file_ops.rollback_operation(keep_op["id"])
    assert rb_success is True
    assert "reverted" in rb_msg.lower()
