"""Unit and integration tests for Module 04 Context-Aware Organization Engine."""

import uuid
from pathlib import Path

from app.db.session import SessionLocal
from app.models.organization import OrganizationGroup, OrganizationPlan
from app.models.scan import ScannedFile, ScanSession
from app.services.context.classifier import classify_file_type
from app.services.context.embedding_engine import embedding_engine
from app.services.context.feature_extractor import feature_extractor
from app.services.context.relationship_engine import context_engine
from app.services.context.similarity_engine import (
    compute_cosine_similarity,
)


def test_component_b_classifier() -> None:
    """Verifies granular file classification into descriptive categories."""
    assert classify_file_type("pdf") == "Documents"
    assert classify_file_type("xlsx") == "Spreadsheets"
    assert classify_file_type("pptx") == "Presentations"
    assert classify_file_type("png") == "Images"
    assert classify_file_type("mp4") == "Videos"
    assert classify_file_type("mp3") == "Audio"
    assert classify_file_type("zip") == "Archives"
    assert classify_file_type("py") == "Development"
    assert classify_file_type("exe") == "Executables"
    assert classify_file_type("unknown_ext") == "Other"


def test_component_a_feature_extractor() -> None:
    """Verifies feature extraction, normalization, tokenization, and prefix detection."""
    f = ScannedFile(
        id=101,
        scan_id="test",
        name="TourEzy_Project_Report_v2.docx",
        extension="docx",
        file_type="Documents",
        size_bytes=45000,
        relative_path="Projects\\TourEzy_Project_Report_v2.docx",
        parent_path="Projects",
    )
    features = feature_extractor.extract_features(f)
    assert features.file_id == 101
    assert features.extension == "docx"
    assert features.category == "Documents"
    assert features.version_tag == "v2"
    assert features.parent_directory == "Projects"
    assert features.folder_depth == 1
    assert features.common_prefix == "tourezy"
    assert "tourezy" in features.tokens
    assert "report" in features.tokens


def test_component_c_and_d_embeddings_and_similarity() -> None:
    """Verifies semantic embeddings and cosine similarity properties."""
    v1 = embedding_engine.embed_text("project report financial balance sheet")
    v2 = embedding_engine.embed_text("quarterly financial report balance statement")
    v_unrelated = embedding_engine.embed_text("heavy metal rock music album mp3")

    assert len(v1) == 384
    assert len(v2) == 384

    sim_related = compute_cosine_similarity(v1, v2)
    sim_unrelated = compute_cosine_similarity(v1, v_unrelated)

    assert sim_related > sim_unrelated
    assert sim_related > 0.40


def test_context_engine_all_scenarios(tmp_path: Path) -> None:
    """Verifies context detection across all specified real-world examples:

    Example 1: San_details/ personal collection preserved (mixed files not split).
    Example 2: TourEzy/ project hierarchy preserved.
    Example 3: Downloads/ unrelated files categorized cleanly.
    Example 4: Related loose files (Project_*) grouped into project folder.
    Example 5: Academic folder (College/Semester_1/) preserved.
    Example 6: Ambiguous files flagged for review.
    """
    files = [
        # Example 1: Personal collection in San_details/
        ScannedFile(
            id=1,
            scan_id="s1",
            name="Resume.pdf",
            extension="pdf",
            file_type="Documents",
            size_bytes=100,
            relative_path="San_details\\Resume.pdf",
            parent_path="San_details",
        ),
        ScannedFile(
            id=2,
            scan_id="s1",
            name="Profile_photo.jpg",
            extension="jpg",
            file_type="Images",
            size_bytes=200,
            relative_path="San_details\\Profile_photo.jpg",
            parent_path="San_details",
        ),
        ScannedFile(
            id=3,
            scan_id="s1",
            name="Certificates.pdf",
            extension="pdf",
            file_type="Documents",
            size_bytes=150,
            relative_path="San_details\\Certificates.pdf",
            parent_path="San_details",
        ),
        ScannedFile(
            id=4,
            scan_id="s1",
            name="ID_proof.png",
            extension="png",
            file_type="Images",
            size_bytes=120,
            relative_path="San_details\\ID_proof.png",
            parent_path="San_details",
        ),
        # Example 2: Project hierarchy in TourEzy/
        ScannedFile(
            id=5,
            scan_id="s1",
            name="README.md",
            extension="md",
            file_type="Documents",
            size_bytes=50,
            relative_path="TourEzy\\README.md",
            parent_path="TourEzy",
        ),
        ScannedFile(
            id=6,
            scan_id="s1",
            name="server.py",
            extension="py",
            file_type="Development",
            size_bytes=300,
            relative_path="TourEzy\\Backend\\server.py",
            parent_path="TourEzy\\Backend",
        ),
        # Example 3: Unrelated loose files in Downloads/
        ScannedFile(
            id=7,
            scan_id="s1",
            name="invoice_109.pdf",
            extension="pdf",
            file_type="Documents",
            size_bytes=80,
            relative_path="invoice_109.pdf",
            parent_path="",
        ),
        ScannedFile(
            id=8,
            scan_id="s1",
            name="vacation_movie.mp4",
            extension="mp4",
            file_type="Videos",
            size_bytes=9000,
            relative_path="vacation_movie.mp4",
            parent_path="",
        ),
        # Example 4: Related loose files sharing prefix
        ScannedFile(
            id=9,
            scan_id="s1",
            name="Project_Report_Final.pdf",
            extension="pdf",
            file_type="Documents",
            size_bytes=500,
            relative_path="Project_Report_Final.pdf",
            parent_path="",
        ),
        ScannedFile(
            id=10,
            scan_id="s1",
            name="Project_Presentation.pptx",
            extension="pptx",
            file_type="Presentations",
            size_bytes=600,
            relative_path="Project_Presentation.pptx",
            parent_path="",
        ),
        # Example 5: Academic collection
        ScannedFile(
            id=11,
            scan_id="s1",
            name="Assignment1.docx",
            extension="docx",
            file_type="Documents",
            size_bytes=70,
            relative_path="College\\Semester_1\\Assignments\\Assignment1.docx",
            parent_path="College\\Semester_1\\Assignments",
        ),
        # Example 6: Ambiguous file
        ScannedFile(
            id=12,
            scan_id="s1",
            name="untitled_data.tmp",
            extension="tmp",
            file_type="Other",
            size_bytes=10,
            relative_path="untitled_data.tmp",
            parent_path="",
        ),
    ]

    features = feature_extractor.extract_batch(files)
    clusters, decisions = context_engine.analyze_collection(features, str(tmp_path))

    dec_by_id = {d.file_id: d for d in decisions}

    # Verify Example 1: San_details/ is preserved
    assert dec_by_id[1].strategy == "preserve_existing"
    assert dec_by_id[2].strategy == "preserve_existing"
    assert "San_details" in dec_by_id[1].proposed_relative_path

    # Verify Example 2: TourEzy/ is preserved
    assert dec_by_id[5].strategy == "preserve_existing"
    assert dec_by_id[6].strategy == "preserve_existing"

    # Verify Example 3: Unrelated files categorized
    assert dec_by_id[8].strategy == "categorize_loose"
    assert "Videos" in dec_by_id[8].proposed_relative_path

    # Verify Example 4: Project files grouped
    assert dec_by_id[9].strategy == "group_related"
    assert dec_by_id[10].strategy == "group_related"
    assert "Project" in dec_by_id[9].proposed_relative_path
    assert "Project" in dec_by_id[10].proposed_relative_path

    # Verify Example 5: Academic folder preserved
    assert dec_by_id[11].strategy == "preserve_existing"

    # Verify Example 6: Ambiguous file flagged
    assert dec_by_id[12].strategy == "needs_review"
    assert dec_by_id[12].ambiguous is True


def test_api_groups_and_model_status() -> None:
    """Verifies embedding engine status and organization groups persistence."""
    # 1. Model status
    assert embedding_engine.status["dimension"] == 384
    assert "is_available" in embedding_engine.status

    # 2. Plan groups persistence
    db = SessionLocal()
    try:
        plan_id = str(uuid.uuid4())
        scan_id = str(uuid.uuid4())
        scan = ScanSession(id=scan_id, root_path="C:\\Test", status="completed")
        plan = OrganizationPlan(id=plan_id, scan_id=scan_id, root_path="C:\\Test", status="draft")
        group = OrganizationGroup(
            plan_id=plan_id,
            group_name="Personal Documents",
            group_type="personal_collection",
            confidence="High",
            explanation="Personal certificates and resume.",
            evidence='["Detected identity tokens"]',
            file_count=3,
        )
        db.add_all([scan, plan, group])
        db.commit()

        groups = db.query(OrganizationGroup).filter(OrganizationGroup.plan_id == plan_id).all()
        assert len(groups) == 1
        assert groups[0].group_name == "Personal Documents"
        assert groups[0].confidence == "High"
    finally:
        db.close()
