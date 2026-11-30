"""Unit and integration tests for Installed Applications Management."""

import sys
from unittest.mock import patch
import pytest
from fastapi.testclient import TestClient

from app.api.v1.endpoints.applications import (
    handle_app_action,
    list_applications,
    refresh_applications,
)
from app.core.config import settings
from app.db.init_db import init_db
from app.db.session import SessionLocal
from app.main import app
from app.models.system_management import ApplicationInventory, FileOperationJournal
from app.schemas.system_management import ApplicationActionRequest
from app.services.app_inventory import ApplicationInventoryService, _compare_versions


@pytest.fixture(autouse=True)
def setup_database():
    """Ensure database schema is created and cleaned after test."""
    init_db()
    yield
    db = SessionLocal()
    try:
        db.query(ApplicationInventory).filter(ApplicationInventory.name.contains("TestApp")).delete(synchronize_session=False)
        db.query(FileOperationJournal).filter(FileOperationJournal.operation_type.contains("app_")).delete(synchronize_session=False)
        db.commit()
    finally:
        db.close()


@pytest.fixture
def db_session():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def test_version_comparison():
    """Verify semantic and numeric version comparison logic."""
    assert _compare_versions("1.0.0", "1.0.1") == -1
    assert _compare_versions("2.5.0", "2.4.9") == 1
    assert _compare_versions("3.14.0", "3.14.0") == 0
    assert _compare_versions("0.5.10", "0.5.11") == -1
    assert _compare_versions("2025.3", "2025.3.1") == -1


def test_multi_source_scan(db_session):
    """Test application discovery from registry and application-specific sources."""
    service = ApplicationInventoryService(db_session)
    apps = service.scan_applications(persist=True)

    assert isinstance(apps, list)
    assert len(apps) > 0

    # Verify required schema fields
    for a in apps[:10]:
        assert "name" in a and a["name"]
        assert "install_location" in a
        assert "can_move" in a
        assert a["can_move"] is False  # CRITICAL INVARIANT: applications are never relocatable
        assert "safety_note" in a
        assert "health_status" in a
        assert a["health_status"] in ("healthy", "attention_needed", "outdated")


def test_evidence_based_health_checks(db_session, tmp_path):
    """Verify health status reflects actual binary and folder existence on disk."""
    service = ApplicationInventoryService(db_session)

    # 1. Healthy App (both dir and exe exist)
    healthy_dir = tmp_path / "HealthyApp"
    healthy_dir.mkdir()
    healthy_exe = healthy_dir / "app.exe"
    healthy_exe.write_text("binary", encoding="utf-8")

    app1 = {
        "name": "TestApp Healthy",
        "install_location": str(healthy_dir),
        "executable_path": str(healthy_exe),
        "version": "1.0.0",
        "health_status": "healthy",
    }
    service._audit_app_health(app1)
    assert app1["health_status"] == "healthy"
    assert "Verified" in app1["health_notes"]

    # 2. Attention Needed App (folder missing on disk)
    missing_dir = tmp_path / "MissingApp"
    app2 = {
        "name": "TestApp Missing",
        "install_location": str(missing_dir),
        "executable_path": str(missing_dir / "missing.exe"),
        "version": "1.0.0",
        "health_status": "healthy",
    }
    service._audit_app_health(app2)
    assert app2["health_status"] == "attention_needed"
    assert "not found on disk" in app2["health_notes"]


def test_multiple_installation_detection(db_session):
    """Verify that multiple installations of the same family are grouped and not flagged as duplicates."""
    service = ApplicationInventoryService(db_session)
    mock_apps = [
        {"name": "Python 3.10", "install_location": "C:\\Python310"},
        {"name": "Python 3.14", "install_location": "C:\\Python314"},
        {"name": "Visual Studio Code (User)", "install_location": "C:\\Users\\User\\Code"},
        {"name": "Visual Studio Code (System)", "install_location": "C:\\Program Files\\Code"},
        {"name": "Notepad++", "install_location": "C:\\Program Files\\Notepad++"},
    ]

    service._detect_multiple_installations(mock_apps)

    assert mock_apps[0].get("is_multiple_installation") is True
    assert mock_apps[0].get("multiple_instance_group") == "Python"
    assert mock_apps[1].get("is_multiple_installation") is True

    assert mock_apps[2].get("is_multiple_installation") is True
    assert mock_apps[2].get("multiple_instance_group") == "Visual studio code"
    assert mock_apps[3].get("is_multiple_installation") is True

    assert mock_apps[4].get("is_multiple_installation") is not True


def test_application_actions_and_safety(db_session, tmp_path):
    """Verify actions execution and mandatory confirmation for uninstalls."""
    service = ApplicationInventoryService(db_session)

    test_dir = tmp_path / "TestAppFolder"
    test_dir.mkdir()
    test_exe = test_dir / "test.exe"
    test_exe.write_text("dummy", encoding="utf-8")

    rec = ApplicationInventory(
        name="TestApp Suite",
        publisher="TestOrg",
        version="1.0.0",
        install_location=str(test_dir),
        executable_path=str(test_exe),
        uninstall_string=f'"{test_dir / "uninst.exe"}"',
        can_move=False,
        safety_note="Protected.",
    )
    db_session.add(rec)
    db_session.commit()
    db_session.refresh(rec)

    # 1. Open Folder action
    with patch("os.startfile", create=True) as mock_startfile:
        res_folder = service.execute_app_action(rec.id, "open_folder")
        assert res_folder["success"] is True

    # 2. Check update action
    res_update = service.execute_app_action(rec.id, "check_update")
    assert res_update["success"] is True

    # 3. Uninstall WITHOUT confirmation MUST raise PermissionError
    with pytest.raises(PermissionError):
        service.execute_app_action(rec.id, "uninstall", confirmed=False)

    # 4. Uninstall WITH confirmation launches uninstaller safely
    with patch("subprocess.Popen") as mock_popen:
        res_uninst = service.execute_app_action(rec.id, "uninstall", confirmed=True)
        assert res_uninst["success"] is True
        assert "Official Windows uninstaller launched" in res_uninst["message"]

    # 5. Check audit journal entry was recorded
    journal = (
        db_session.query(FileOperationJournal)
        .filter(FileOperationJournal.operation_type == "app_uninstall_initiated")
        .first()
    )
    assert journal is not None


def test_application_api_endpoints(db_session):
    """Verify FastAPI router endpoints for applications."""
    # 1. List applications
    resp_list = list_applications(db_session)
    assert resp_list.total_count > 0
    assert len(resp_list.applications) > 0

    first_app = resp_list.applications[0]
    assert first_app.id > 0
    assert first_app.name

    # 2. Refresh scan
    resp_refresh = refresh_applications(db_session)
    assert resp_refresh.total_count > 0

    # 3. Action on invalid app id -> 404
    from fastapi import HTTPException
    with pytest.raises(HTTPException) as exc_info:
        handle_app_action(999999, ApplicationActionRequest(action="open"), db_session)
    assert exc_info.value.status_code == 404
