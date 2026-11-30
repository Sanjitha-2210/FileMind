"""Integration tests for Organization API endpoints."""

import uuid
from pathlib import Path

from fastapi import status
from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.models.scan import ScannedFile, ScanSession


def test_organization_api_full_flow(
    client: TestClient,
    auth_headers: dict[str, str],
    tmp_path: Path,
) -> None:
    """Tests the full API flow: analyze scan, retrieve plan, list entries, preview, edit, delete."""
    db = SessionLocal()
    scan_id = str(uuid.uuid4())
    scan = ScanSession(id=scan_id, root_path=str(tmp_path), status="completed")
    db.add(scan)
    db.flush()

    file1 = ScannedFile(
        scan_id=scan_id,
        name="Quarterly_Report_2026.pdf",
        extension="pdf",
        file_type="Documents",
        size_bytes=1024,
        relative_path="Quarterly_Report_2026.pdf",
        parent_path="",
    )
    file2 = ScannedFile(
        scan_id=scan_id,
        name="server_code.py",
        extension="py",
        file_type="Development",
        size_bytes=512,
        relative_path="server_code.py",
        parent_path="",
    )
    db.add_all([file1, file2])
    db.commit()
    db.close()

    # 1. Analyze scan
    analyze_resp = client.post(
        "/api/v1/organization/analyze",
        json={"scan_id": scan_id},
        headers=auth_headers,
    )
    assert analyze_resp.status_code == status.HTTP_201_CREATED
    plan_data = analyze_resp.json()
    plan_id = plan_data["id"]
    assert plan_data["total_files"] == 2

    # 2. List plans
    plans_resp = client.get("/api/v1/organization/plans", headers=auth_headers)
    assert plans_resp.status_code == status.HTTP_200_OK
    assert len(plans_resp.json()) >= 1

    # 3. Get plan details
    get_plan_resp = client.get(f"/api/v1/organization/plans/{plan_id}", headers=auth_headers)
    assert get_plan_resp.status_code == status.HTTP_200_OK
    assert get_plan_resp.json()["id"] == plan_id

    # 4. Get paginated entries
    entries_resp = client.get(f"/api/v1/organization/plans/{plan_id}/entries", headers=auth_headers)
    assert entries_resp.status_code == status.HTTP_200_OK
    entries_data = entries_resp.json()
    assert len(entries_data["items"]) == 2
    entry_id = entries_data["items"][0]["id"]

    # 5. Update entry (edit destination & review)
    patch_resp = client.patch(
        f"/api/v1/organization/plans/{plan_id}/entries/{entry_id}",
        json={"custom_destination": "Custom/Work/Report.pdf", "review_status": "custom"},
        headers=auth_headers,
    )
    assert patch_resp.status_code == status.HTTP_200_OK
    assert patch_resp.json()["custom_destination"] == "Custom/Work/Report.pdf"

    # 6. Get Preview
    preview_resp = client.get(f"/api/v1/organization/plans/{plan_id}/preview", headers=auth_headers)
    assert preview_resp.status_code == status.HTTP_200_OK
    preview_data = preview_resp.json()
    assert len(preview_data["after_tree"]) >= 1

    # 7. Approve plan
    approve_resp = client.post(
        f"/api/v1/organization/plans/{plan_id}/approve", headers=auth_headers
    )
    assert approve_resp.status_code == status.HTTP_200_OK
    assert approve_resp.json()["status"] == "approved"

    # 8. Delete plan
    del_resp = client.delete(f"/api/v1/organization/plans/{plan_id}", headers=auth_headers)
    assert del_resp.status_code == status.HTTP_200_OK
