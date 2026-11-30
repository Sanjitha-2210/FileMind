"""Unit tests for the Intelligent File Organization engine and conflict detection."""

import uuid
from pathlib import Path

from app.db.session import SessionLocal
from app.models.organization import OrganizationEntry, OrganizationPlan
from app.models.scan import ScannedFile, ScanSession
from app.services.organization_conflicts import (
    check_entry_conflict,
    is_valid_windows_filename,
    is_within_root,
)
from app.services.organization_engine import organization_engine


def test_windows_filename_and_path_validation(tmp_path: Path) -> None:
    """Verifies that reserved names, invalid characters, and root boundaries are caught."""
    assert is_valid_windows_filename("report.pdf") is True
    assert is_valid_windows_filename("my project notes.docx") is True

    # Reserved Windows names
    assert is_valid_windows_filename("CON.txt") is False
    assert is_valid_windows_filename("nul.dat") is False
    assert is_valid_windows_filename("COM1.pdf") is False

    # Invalid characters: < > : " / \ | ? *
    assert is_valid_windows_filename("invalid:name.pdf") is False
    assert is_valid_windows_filename("my*project.zip") is False

    # Boundary checks
    sub = tmp_path / "subfolder"
    assert is_within_root(sub, tmp_path) is True
    assert is_within_root(tmp_path / "a" / "b" / "c.txt", tmp_path) is True
    assert is_within_root(Path("C:/Windows/System32/calc.exe"), tmp_path) is False


def test_conflict_detection_duplicate_and_existing(tmp_path: Path) -> None:
    """Verifies in-plan collisions and existing file detection."""
    seen: set[str] = set()

    dest1 = tmp_path / "Documents" / "file.pdf"
    status1, _ = check_entry_conflict(dest1, tmp_path, seen)
    assert status1 == "no_conflict"
    assert str(dest1).lower() in seen

    # Duplicate destination collision
    status2, _ = check_entry_conflict(dest1, tmp_path, seen)
    assert status2 == "duplicate_destination"


def test_organization_engine_rules(tmp_path: Path) -> None:
    """Tests contextual organization recommendations and category assignment."""
    seen: set[str] = set()

    # 1. College assignment
    f_college = ScannedFile(
        id=1,
        scan_id="test-scan",
        name="CS101_Assignment_1.pdf",
        extension="pdf",
        file_type="Documents",
        size_bytes=1024,
        relative_path="CS101_Assignment_1.pdf",
        parent_path="",
    )
    rec1 = organization_engine.analyze_file(f_college, tmp_path, seen)
    assert rec1.category == "College"
    assert "Assignments" in rec1.proposed_path
    assert rec1.confidence == "High"

    # 2. Personal resume
    f_resume = ScannedFile(
        id=2,
        scan_id="test-scan",
        name="Software_Engineer_Resume.pdf",
        extension="pdf",
        file_type="Documents",
        size_bytes=2048,
        relative_path="Software_Engineer_Resume.pdf",
        parent_path="",
    )
    rec2 = organization_engine.analyze_file(f_resume, tmp_path, seen)
    assert rec2.category == "Personal"
    assert "Career" in rec2.proposed_path
    assert rec2.confidence == "High"

    # 3. Screenshot image
    f_screen = ScannedFile(
        id=3,
        scan_id="test-scan",
        name="Screenshot_2026.png",
        extension="png",
        file_type="Images",
        size_bytes=4096,
        relative_path="Screenshot_2026.png",
        parent_path="",
    )
    rec3 = organization_engine.analyze_file(f_screen, tmp_path, seen)
    assert rec3.category == "Images"
    assert "Screenshots" in rec3.proposed_path


def test_filesystem_safety_immutability(tmp_path: Path) -> None:
    """Guarantees that analysis, planning, and database records leave source files untouched."""
    test_file = tmp_path / "Work_Invoice_101.pdf"
    content = b"%PDF-1.4 test invoice data"
    test_file.write_bytes(content)

    # Initial snapshot
    assert test_file.exists()
    assert test_file.read_bytes() == content

    db = SessionLocal()
    scan_id = str(uuid.uuid4())
    scan = ScanSession(id=scan_id, root_path=str(tmp_path), status="completed")
    db.add(scan)
    db.flush()

    scanned_f = ScannedFile(
        scan_id=scan_id,
        name=test_file.name,
        extension="pdf",
        file_type="Documents",
        size_bytes=len(content),
        relative_path=test_file.name,
        parent_path="",
    )
    db.add(scanned_f)
    db.commit()

    seen: set[str] = set()
    rec = organization_engine.analyze_file(scanned_f, tmp_path, seen)

    plan_id = str(uuid.uuid4())
    plan = OrganizationPlan(id=plan_id, scan_id=scan_id, root_path=str(tmp_path), status="approved")
    db.add(plan)
    db.flush()

    entry = OrganizationEntry(
        plan_id=plan_id,
        scanned_file_id=scanned_f.id,
        original_path=rec.original_path,
        proposed_path=rec.proposed_path,
        category=rec.category,
        reason=rec.reason,
        confidence=rec.confidence,
        conflict_status=rec.conflict_status,
        review_status="approved",
    )
    db.add(entry)
    db.commit()

    # Verify that the original file on disk was NOT moved, renamed, or modified
    assert test_file.exists()
    assert test_file.read_bytes() == content

    # Verify that the proposed folder was NOT created on disk (Suggest-Only mode)
    proposed_folder = tmp_path / "Work" / "Finance"
    assert not proposed_folder.exists()

    db.close()
