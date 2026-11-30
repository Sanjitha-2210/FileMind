"""Unit and integration tests for Project Folder Intelligence & Findings Review."""

import os
from pathlib import Path

import pytest

from app.api.v1.endpoints.project_intelligence import (
    apply_batch_organization,
    get_organization_proposals,
    get_project_structure,
    get_projects_summary,
    inspect_project,
    undo_organization,
)
from app.db.init_db import init_db
from app.db.session import SessionLocal
from app.models.system_management import FileOperationJournal
from app.schemas.project_intelligence import (
    BatchOrganizeRequest,
    ProjectInspectRequest,
)
from app.services.context.project_intelligence_service import ProjectIntelligenceService


@pytest.fixture(autouse=True)
def setup_database():
    """Ensure database schema is created before tests run and cleaned after."""
    init_db()
    yield
    db = SessionLocal()
    try:
        from app.models.project_intelligence import ProjectFinding, ProjectRecord
        db.query(ProjectFinding).filter(ProjectFinding.absolute_path.contains("pytest")).delete(synchronize_session=False)
        db.query(ProjectRecord).filter(ProjectRecord.root_path.contains("pytest")).delete(synchronize_session=False)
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


@pytest.fixture
def mock_project_tree(tmp_path: Path):
    """Creates a realistic project root with:
    - package.json & pyproject.toml
    - valid files
    - 0-byte empty file
    - empty folder
    - unwanted artifact (.DS_Store)
    - .venv and node_modules (which must be preserved intact and NOT scanned for hygiene)
    """
    proj_dir = tmp_path / "TourEzy"
    proj_dir.mkdir()

    # Project indicators
    (proj_dir / "package.json").write_text('{"name": "tourezy"}', encoding="utf-8")
    (proj_dir / "pyproject.toml").write_text("[project]\nname = 'tourezy'", encoding="utf-8")

    # Valid code files
    src_dir = proj_dir / "src"
    src_dir.mkdir()
    (src_dir / "main.py").write_text("print('hello')", encoding="utf-8")

    # 1. Empty file (0 bytes)
    empty_file = proj_dir / "empty_file.txt"
    empty_file.touch()

    # 2. Empty folder
    empty_dir = proj_dir / "unused_folder"
    empty_dir.mkdir()

    # 3. Unwanted artifact
    ds_store = proj_dir / ".DS_Store"
    ds_store.write_text("garbage", encoding="utf-8")

    # 4. Dependency directories that should be skipped by scanner
    venv_dir = proj_dir / ".venv"
    venv_dir.mkdir()
    (venv_dir / "pyvenv.cfg").write_text("home = ...", encoding="utf-8")

    node_modules = proj_dir / "node_modules"
    node_modules.mkdir()
    (node_modules / "dummy.js").write_text("// dummy", encoding="utf-8")

    return proj_dir


def test_inspect_project_findings(db_session, mock_project_tree: Path):
    service = ProjectIntelligenceService(db_session)
    result = service.inspect_project(str(mock_project_tree))

    assert result["name"] == "TourEzy"
    assert result["project_type"] == "software_project"
    assert result["total_findings_count"] >= 3
    assert result["pending_findings_count"] >= 3
    assert result["files_count"] >= 4
    assert result["folders_count"] >= 3

    # Check finding types
    types = {f["finding_type"] for f in result["findings"]}
    assert "empty_file" in types
    assert "empty_folder" in types
    assert "unwanted_artifact" in types

    # Check that .venv and node_modules were ignored and preserved
    for f in result["findings"]:
        assert not f["relative_path"].startswith(".venv")
        assert not f["relative_path"].startswith("node_modules")


def test_project_structure_tree(db_session, mock_project_tree: Path):
    service = ProjectIntelligenceService(db_session)
    proj_result = service.inspect_project(str(mock_project_tree))

    structure = service.get_project_structure(proj_result["id"])
    assert structure["project_name"] == "TourEzy"
    assert structure["findings_count"] >= 3
    assert structure["tree"] is not None

    # Tree root should be TourEzy
    assert "TourEzy" in structure["tree"]["name"]
    children_names = [c["name"] for c in structure["tree"]["children"]]
    assert any("empty_file.txt" in n for n in children_names)
    assert any("unused_folder/" in n for n in children_names)

    # Empty file should be marked empty
    empty_node = next(c for c in structure["tree"]["children"] if "empty_file.txt" in c["name"])
    assert empty_node["is_empty"] is True
    assert empty_node["status"] == "empty"


def test_finding_actions_keep_delete_move(db_session, mock_project_tree: Path, tmp_path: Path):
    service = ProjectIntelligenceService(db_session)
    proj_result = service.inspect_project(str(mock_project_tree))

    empty_file_finding = next(f for f in proj_result["findings"] if f["finding_type"] == "empty_file")
    empty_folder_finding = next(f for f in proj_result["findings"] if f["finding_type"] == "empty_folder")
    artifact_finding = next(f for f in proj_result["findings"] if f["finding_type"] == "unwanted_artifact")

    # 1. Action KEEP
    keep_res = service.execute_finding_action(empty_file_finding["id"], action="keep")
    assert keep_res["status"] == "keep"
    assert os.path.exists(empty_file_finding["absolute_path"])

    # 2. Action DELETE (on empty folder)
    del_res = service.execute_finding_action(empty_folder_finding["id"], action="delete")
    assert del_res["status"] == "deleted"
    assert not os.path.exists(empty_folder_finding["absolute_path"])

    # 3. Action MOVE (on unwanted artifact)
    dest_dir = tmp_path / "ReviewVault"
    move_res = service.execute_finding_action(
        artifact_finding["id"],
        action="move",
        target_move_dir=str(dest_dir),
    )
    assert move_res["status"] == "moved"
    assert not os.path.exists(artifact_finding["absolute_path"])
    assert (dest_dir / ".DS_Store").exists()

    # Check that journal records were created
    journals = db_session.query(FileOperationJournal).all()
    assert len(journals) >= 2


def test_batch_organization_and_undo(db_session, mock_project_tree: Path, tmp_path: Path):
    service = ProjectIntelligenceService(db_session)
    proj_result = service.inspect_project(str(mock_project_tree))

    central_dir = tmp_path / "CentralProjectsHub"

    # 1. Get proposals
    plan = service.get_organization_plan(str(central_dir))
    assert plan["total_proposals"] >= 1
    proposal = next(p for p in plan["proposals"] if p["project_id"] == proj_result["id"])
    assert proposal["structure_preserved"] is True
    assert proposal["destination_path"].endswith("TourEzy")

    # 2. Execute Batch Move
    batch_res = service.execute_batch_organization(
        central_projects_dir=str(central_dir),
        project_ids=[proj_result["id"]],
    )
    assert batch_res["organized_count"] == 1
    new_loc = central_dir / "TourEzy"
    assert new_loc.exists()
    assert (new_loc / "package.json").exists()
    assert (new_loc / "src" / "main.py").exists()
    assert not mock_project_tree.exists()

    # 3. Undo / Revert Move
    undo_res = service.undo_organization()
    assert undo_res["success"] is True
    assert undo_res["reverted_count"] >= 1
    # Original path should now be restored!
    assert mock_project_tree.exists()
    assert (mock_project_tree / "package.json").exists()


def test_api_endpoints_flow(db_session, mock_project_tree: Path, tmp_path: Path):
    # 1. Inspect project via endpoint handler
    inspect_req = ProjectInspectRequest(root_path=str(mock_project_tree))
    inspected = inspect_project(inspect_req, db=db_session)
    assert inspected["name"] == "TourEzy"
    assert inspected["pending_findings_count"] >= 3

    # 2. Summary endpoint
    summary = get_projects_summary(db=db_session)
    assert summary["total_projects"] >= 1
    assert summary["need_review_count"] >= 1

    # 3. Structure endpoint
    struct = get_project_structure(inspected["id"], db=db_session)
    assert struct["project_name"] == "TourEzy"
    assert len(struct["findings"]) >= 3

    # 4. Organization proposals
    central_dir = tmp_path / "APIProjects"
    proposals_res = get_organization_proposals(central_dir=str(central_dir), db=db_session)
    assert proposals_res["total_proposals"] >= 1

    # 5. Batch organize via API
    batch_req = BatchOrganizeRequest(central_directory=str(central_dir), project_ids=[inspected["id"]])
    apply_res = apply_batch_organization(batch_req, db=db_session)
    assert apply_res["organized_count"] == 1

    # 6. Undo via API
    undo_res = undo_organization(db=db_session)
    assert undo_res["success"] is True
