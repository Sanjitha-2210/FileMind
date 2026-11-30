"""Integration tests for the Scan API endpoints."""

import time
from pathlib import Path

from fastapi import status
from fastapi.testclient import TestClient


def test_start_scan_unauthorized(client: TestClient, tmp_path: Path) -> None:
    """Verifies that scan creation requires the X-FileMind-Auth-Token header."""
    response = client.post("/api/v1/scans", json={"root_path": str(tmp_path)})
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_start_scan_invalid_path(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Verifies validation failure on non-existent path."""
    response = client.post(
        "/api/v1/scans",
        json={"root_path": "C:/invalid/nonexistent/directory/1234"},
        headers=auth_headers,
    )
    assert response.status_code == status.HTTP_404_NOT_FOUND


def test_scan_lifecycle_and_results(
    client: TestClient, auth_headers: dict[str, str], tmp_path: Path
) -> None:
    """Tests the full API flow: start scan, check status, retrieve files, summary, and history."""
    # Setup test directory
    sub = tmp_path / "subfolder"
    sub.mkdir()
    (sub / "memo.pdf").write_bytes(b"%PDF-1.4 sample data")
    (tmp_path / "script.py").write_text("print('hello')")

    # 1. Start scan
    start_resp = client.post(
        "/api/v1/scans",
        json={"root_path": str(tmp_path)},
        headers=auth_headers,
    )
    assert start_resp.status_code == status.HTTP_201_CREATED
    data = start_resp.json()
    scan_id = data["scan_id"]
    assert scan_id is not None

    # Wait briefly for background thread completion
    time.sleep(0.5)

    # 2. Get status
    status_resp = client.get(f"/api/v1/scans/{scan_id}/status", headers=auth_headers)
    assert status_resp.status_code == status.HTTP_200_OK
    status_data = status_resp.json()
    assert status_data["status"] in ("completed", "running")

    # 3. Get files
    files_resp = client.get(f"/api/v1/scans/{scan_id}/files", headers=auth_headers)
    assert files_resp.status_code == status.HTTP_200_OK
    files_data = files_resp.json()
    assert files_data["total"] >= 2

    # 4. Filter files by category
    filter_resp = client.get(
        f"/api/v1/scans/{scan_id}/files?file_type=Development", headers=auth_headers
    )
    assert filter_resp.status_code == status.HTTP_200_OK
    dev_items = filter_resp.json()["items"]
    assert any(f["name"] == "script.py" for f in dev_items)

    # 5. Get summary
    summary_resp = client.get(f"/api/v1/scans/{scan_id}/summary", headers=auth_headers)
    assert summary_resp.status_code == status.HTTP_200_OK
    summary_data = summary_resp.json()
    assert len(summary_data["categories"]) >= 1

    # 6. List scans history
    list_resp = client.get("/api/v1/scans", headers=auth_headers)
    assert list_resp.status_code == status.HTTP_200_OK
    assert list_resp.json()["total"] >= 1
