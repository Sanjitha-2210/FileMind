"""Comprehensive unit tests for Module 05: Whole-System Discovery, Storage, Archives, and Safe Execution."""

from pathlib import Path

from app.services.app_inventory import app_inventory_service
from app.services.archive_service import archive_service
from app.services.context.project_detector import project_detector
from app.services.drive_service import drive_service
from app.services.path_recommendation_engine import path_recommendation_engine
from app.services.safe_file_operations import compute_file_sha256, safe_file_ops
from app.services.scanner_policy import default_scanner_policy


def test_dynamic_drive_discovery() -> None:
    """Verifies that logical drives are dynamically discovered without hardcoding."""
    drives = drive_service.discover_drives(persist=True)
    assert len(drives) >= 1
    system_d = next(d for d in drives if d["is_system_drive"])
    assert system_d["drive_letter"].endswith(":")
    assert system_d["total_bytes"] > 0
    assert system_d["free_bytes"] > 0
    assert system_d["is_accessible"] is True
    assert system_d["filesystem"] in {"NTFS", "FAT32", "exFAT", "ReFS"}


def test_scanner_policy_protection(tmp_path: Path) -> None:
    """Verifies policy blocks Windows system roots, reparse points, and protected OS files."""
    # 1. Protected directories
    win_dir = tmp_path / "Windows"
    win_dir.mkdir()
    allowed, reason = default_scanner_policy.evaluate_directory(win_dir, tmp_path)
    assert allowed is False
    assert "Protected" in reason

    prog_dir = tmp_path / "Program Files"
    prog_dir.mkdir()
    allowed_p, reason_p = default_scanner_policy.evaluate_directory(prog_dir, tmp_path)
    assert allowed_p is False
    assert "Protected" in reason_p

    # Normal user directory
    user_dir = tmp_path / "Projects"
    user_dir.mkdir()
    allowed_u, _ = default_scanner_policy.evaluate_directory(user_dir, tmp_path)
    assert allowed_u is True

    # 2. Protected system files
    pagefile = tmp_path / "pagefile.sys"
    f_allowed, f_reason = default_scanner_policy.evaluate_file(pagefile)
    assert f_allowed is False
    assert "Protected" in f_reason


def test_project_detector_signatures(tmp_path: Path) -> None:
    """Verifies project detection for software, academic, and certificate folders."""
    # 1. Software project with package.json
    node_proj = tmp_path / "TourEzy"
    node_proj.mkdir()
    sig = project_detector.detect_project_in_directory(
        node_proj, ["package.json", "tsconfig.json", "src"]
    )
    assert sig is not None
    assert sig.project_type == "software_project"
    assert sig.is_codebase is True
    assert "TourEzy" in sig.recommended_parent_folder

    # 2. Academic coursework
    college_dir = tmp_path / "Semester_1_Assignments"
    college_dir.mkdir()
    sig_acad = project_detector.detect_project_in_directory(
        college_dir, ["Assignment1.docx", "Lecture1.pdf"]
    )
    assert sig_acad is not None
    assert sig_acad.project_type == "academic_project"

    # 3. Certificate dossier
    cert_dir = tmp_path / "Certificates"
    cert_dir.mkdir()
    sig_cert = project_detector.detect_project_in_directory(
        cert_dir, ["AWS_Certificate.pdf", "Python_Diploma.pdf"]
    )
    assert sig_cert is not None
    assert sig_cert.project_type == "certificate_dossier"


def test_application_inventory_safety() -> None:
    """Verifies that installed applications have can_move=False safety restriction."""
    apps = app_inventory_service.scan_applications(persist=True)
    assert len(apps) >= 1
    for app in apps:
        assert app["can_move"] is False
        assert len(app["safety_note"]) > 0


def test_safe_file_operations_and_rollback(tmp_path: Path) -> None:
    """Verifies atomic move, checksum calculation, and 1-click rollback."""
    src_file = tmp_path / "source_doc.txt"
    src_file.write_text("FileMind Safe Operation Test Content", encoding="utf-8")
    dst_file = tmp_path / "target_sub" / "moved_doc.txt"

    original_hash = compute_file_sha256(src_file)

    # Move file
    success, msg, _ = safe_file_ops.execute_move(src_file, dst_file)
    assert success is True
    assert not src_file.exists()
    assert dst_file.exists()
    assert compute_file_sha256(dst_file) == original_hash

    # Rollback via journal
    history = safe_file_ops.list_journal(limit=1)
    assert len(history) >= 1
    last_op_id = history[0]["id"]

    roll_success, roll_msg = safe_file_ops.rollback_operation(last_op_id)
    assert roll_success is True
    assert src_file.exists()
    assert not dst_file.exists()
    assert compute_file_sha256(src_file) == original_hash


def test_archive_creation_and_restoration(tmp_path: Path) -> None:
    """Verifies ZIP archive creation, SHA-256 calculation, testzip integrity, and restoration."""
    proj_folder = tmp_path / "ArchiveTargetProject"
    proj_folder.mkdir()
    (proj_folder / "file1.txt").write_text("Hello Archive 1", encoding="utf-8")
    (proj_folder / "sub").mkdir()
    (proj_folder / "sub" / "file2.txt").write_text("Hello Sub Archive 2", encoding="utf-8")

    archive_res = archive_service.create_archive(
        source_path_str=str(proj_folder),
        archive_name="backup_test.zip",
        output_dir_str=str(tmp_path),
        delete_source_after=False,
    )
    assert archive_res["is_verified"] is True
    assert len(archive_res["checksum_sha256"]) == 64
    archive_zip_path = Path(archive_res["archive_path"])
    assert archive_zip_path.exists()

    # Restore into fresh directory
    restore_target = tmp_path / "RestoredDir"
    restore_res = archive_service.restore_archive(
        archive_id=archive_res["id"],
        target_dir_str=str(restore_target),
    )
    assert restore_res["status"] == "restored"
    assert (restore_target / "file1.txt").read_text(encoding="utf-8") == "Hello Archive 1"
    assert (restore_target / "sub" / "file2.txt").read_text(encoding="utf-8") == "Hello Sub Archive 2"


def test_path_recommendations_and_safety(tmp_path: Path) -> None:
    """Verifies intelligent path recommendation logic and system protection."""
    # 1. Protected OS location
    protected_p = "C:\\Windows\\System32\\cmd.exe"
    rec_os = path_recommendation_engine.recommend_path(protected_p)
    assert rec_os["can_move"] is False
    assert "Protected" in rec_os["reason"]

    # 2. Installer package
    installer_p = str(tmp_path / "node-v20.10.0-x64.msi")
    rec_inst = path_recommendation_engine.recommend_path(installer_p)
    assert rec_inst["can_move"] is True
    assert "Installers" in rec_inst["recommended_path"]

    # 3. Certificate document
    cert_p = str(tmp_path / "AWS_Solutions_Architect_Certificate.pdf")
    rec_cert = path_recommendation_engine.recommend_path(cert_p)
    assert "Certificates" in rec_cert["recommended_path"]


def test_storage_cleanup_execution(tmp_path: Path) -> None:
    """Verifies that safe cleanup properly removes unneeded files and journals operations."""
    from app.services.storage_analysis import storage_analysis_service

    test_temp_file = tmp_path / "test_junk.tmp"
    test_temp_file.write_text("temporary log junk data")
    assert test_temp_file.exists()

    res = storage_analysis_service.execute_cleanup(
        paths=[str(test_temp_file)],
        clean_temp_files=False,
        confirmed=True,
    )
    assert res["success"] is True
    assert res["files_deleted_count"] >= 1
    assert not test_temp_file.exists()
