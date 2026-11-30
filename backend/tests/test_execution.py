"""Unit tests for the filesystem execution and rollback engine."""

import uuid
from pathlib import Path

from app.db.session import SessionLocal
from app.models.organization import OrganizationEntry, OrganizationPlan
from app.models.scan import ScannedFile, ScanSession
from app.services.organization_executor import organization_executor


def test_execution_dry_run_and_real_move(tmp_path: Path) -> None:
    """Verifies dry-run simulation and physical movement with rollback."""
    test_folder = tmp_path / "ExecFolder"
    test_folder.mkdir()

    # Create real files on disk
    file_doc = test_folder / "contract_draft.docx"
    file_doc.write_text("Confidential company agreement")

    file_img = test_folder / "screenshot_2026.png"
    file_img.write_text("Binary png data")

    db = SessionLocal()
    try:
        # Create scan record
        scan_id = str(uuid.uuid4())
        scan = ScanSession(
            id=scan_id, root_path=str(test_folder), status="completed", total_files=2
        )
        db.add(scan)
        db.flush()

        # Add scanned file entries
        sf1 = ScannedFile(
            scan_id=scan_id,
            name=file_doc.name,
            extension="docx",
            file_type="Documents",
            size_bytes=len(file_doc.read_bytes()),
            relative_path=file_doc.name,
            parent_path="",
        )
        sf2 = ScannedFile(
            scan_id=scan_id,
            name=file_img.name,
            extension="png",
            file_type="Images",
            size_bytes=len(file_img.read_bytes()),
            relative_path=file_img.name,
            parent_path="",
        )
        db.add_all([sf1, sf2])
        db.flush()

        # Create organization plan
        plan_id = str(uuid.uuid4())
        plan = OrganizationPlan(
            id=plan_id,
            scan_id=scan_id,
            root_path=str(test_folder),
            status="approved",
            total_files=2,
            suggested_files=2,
            unchanged_files=0,
            conflict_count=0,
        )
        db.add(plan)
        db.flush()

        # Add organization recommendation entries
        e1 = OrganizationEntry(
            plan_id=plan_id,
            scanned_file_id=sf1.id,
            original_path=file_doc.name,
            proposed_path=str(Path("Documents") / "Work" / file_doc.name),
            category="Work",
            reason="Contract keywords match workplace document.",
            confidence="High",
            conflict_status="no_conflict",
            review_status="approved",
        )
        e2 = OrganizationEntry(
            plan_id=plan_id,
            scanned_file_id=sf2.id,
            original_path=file_img.name,
            proposed_path=str(Path("Images") / "Screenshots" / file_img.name),
            category="Images",
            reason="Screenshot pattern.",
            confidence="High",
            conflict_status="no_conflict",
            review_status="approved",
        )
        db.add_all([e1, e2])
        db.commit()

        # 1. Test Dry Run (Files must NOT move)
        dry_res = organization_executor.execute_plan(plan=plan, db=db, dry_run=True)
        assert dry_res.dry_run is True
        assert dry_res.moved_count == 2
        assert file_doc.exists()
        assert file_img.exists()

        # 2. Test Real Execution (Files must move to categories)
        exec_res = organization_executor.execute_plan(plan=plan, db=db, dry_run=False)
        assert exec_res.dry_run is False
        assert exec_res.status == "executed"
        assert exec_res.moved_count == 2

        # Verify original files are gone from root
        assert not file_doc.exists()
        assert not file_img.exists()

        # Verify files now exist at target category locations
        moved_doc = test_folder / "Documents" / "Work" / "contract_draft.docx"
        moved_img = test_folder / "Images" / "Screenshots" / "screenshot_2026.png"
        assert moved_doc.exists()
        assert moved_img.exists()
        assert moved_doc.read_text() == "Confidential company agreement"

        # 3. Test Undo / Rollback (Files must restore to original root locations)
        undo_res = organization_executor.undo_plan(plan=plan, db=db)
        assert undo_res.status == "reverted"
        assert undo_res.total_reverted == 2
        assert undo_res.failed_revert_count == 0

        # Verify files restored
        assert file_doc.exists()
        assert file_img.exists()
        assert not moved_doc.exists()
        assert not moved_img.exists()

    finally:
        db.close()
