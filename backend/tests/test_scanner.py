"""Unit tests for the FileScanner service, directory boundaries and error handling."""

import uuid
from pathlib import Path

from app.db.session import SessionLocal
from app.models.scan import ScannedFile, ScanSession
from app.services.file_scanner import file_scanner_service


def test_file_scanner_service_success(tmp_path: Path) -> None:
    """Verifies that the scanner collects files, sizes, extensions, and categories accurately."""
    # Create test directory structure with synthetic files
    doc_dir = tmp_path / "docs"
    doc_dir.mkdir()
    (doc_dir / "report.pdf").write_bytes(b"PDF CONTENT 12345")
    (doc_dir / "data.csv").write_text("a,b,c\n1,2,3")

    img_dir = tmp_path / "images"
    img_dir.mkdir()
    (img_dir / "photo.png").write_bytes(b"\x89PNG\r\n\x1a\n" + b"0" * 50)

    # Database session setup
    db = SessionLocal()
    scan_id = str(uuid.uuid4())
    session = ScanSession(id=scan_id, root_path=str(tmp_path), status="pending")
    db.add(session)
    db.commit()

    file_scanner_service.register_scan(scan_id)
    file_scanner_service.scan_directory(scan_id, str(tmp_path))

    db.refresh(session)
    assert session.status == "completed"
    assert session.total_files == 3
    assert session.total_directories == 2
    assert session.total_size_bytes > 0

    scanned_files = db.query(ScannedFile).filter(ScannedFile.scan_id == scan_id).all()
    assert len(scanned_files) == 3

    categories = {f.file_type for f in scanned_files}
    assert "Documents" in categories
    assert "Images" in categories

    db.close()


def test_file_scanner_cancellation(tmp_path: Path) -> None:
    """Verifies that signalling cancellation safely halts scanning."""
    # Create several files
    for i in range(20):
        (tmp_path / f"test_{i}.txt").write_text("sample content")

    db = SessionLocal()
    scan_id = str(uuid.uuid4())
    session = ScanSession(id=scan_id, root_path=str(tmp_path), status="pending")
    db.add(session)
    db.commit()

    file_scanner_service.register_scan(scan_id)
    # Immediately trigger cancellation
    file_scanner_service.cancel_scan(scan_id)
    file_scanner_service.scan_directory(scan_id, str(tmp_path))

    db.refresh(session)
    assert session.status == "cancelled"
    db.close()


def test_file_scanner_invalid_path() -> None:
    """Verifies that non-existent paths record failure status gracefully."""
    db = SessionLocal()
    scan_id = str(uuid.uuid4())
    non_existent = "C:/path/that/definitely/does/not/exist/98765"
    session = ScanSession(id=scan_id, root_path=non_existent, status="pending")
    db.add(session)
    db.commit()

    file_scanner_service.register_scan(scan_id)
    file_scanner_service.scan_directory(scan_id, non_existent)

    db.refresh(session)
    assert session.status == "failed"
    db.close()
