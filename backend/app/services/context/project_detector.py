"""Intelligent Context and Project Detection Engine (Feature C).

Extends Module 04 by detecting multi-file project boundaries, software codebases,
academic research, media dossiers, and datasets across single or multiple drives.
Never breaks project hierarchies or splits repositories across separate directories.
"""

from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

PROJECT_MANIFEST_INDICATORS = {
    "package.json": ("Node.js / JavaScript / TypeScript Project", "High"),
    "pyproject.toml": ("Python Project", "High"),
    "requirements.txt": ("Python Project", "High"),
    "cargo.toml": ("Rust Project", "High"),
    "pom.xml": ("Java / Maven Project", "High"),
    "build.gradle": ("Gradle / Android Project", "High"),
    "go.mod": ("Go Project", "High"),
    "cmakelists.txt": ("C / C++ Project", "High"),
    "composer.json": ("PHP Project", "High"),
    "gemfile": ("Ruby Project", "High"),
    ".git": ("Git Version Control Repository", "High"),
    "dockerfile": ("Containerized Application", "Medium"),
    "docker-compose.yml": ("Containerized Stack", "High"),
    "readme.md": ("Documented Project", "Medium"),
    "solution.sln": ("Visual Studio Solution", "High"),
    "vite.config.ts": ("Vite Web Project", "High"),
    "tsconfig.json": ("TypeScript Project", "High"),
}

ACADEMIC_KEYWORDS = {
    "thesis",
    "dissertation",
    "assignment",
    "semester",
    "syllabus",
    "coursework",
    "lecture",
    "homework",
    "curriculum",
    "midterm",
    "final_exam",
}

CERTIFICATE_KEYWORDS = {
    "certificate",
    "certification",
    "diploma",
    "license",
    "credential",
    "badge",
    "achievement",
}

DATASET_EXTENSIONS = {
    "parquet",
    "feather",
    "h5",
    "hdf5",
    "csv",
    "tsv",
    "jsonl",
    "sqlite3",
    "arrow",
    "npy",
    "npz",
}

INSTALLER_EXTENSIONS = {
    "exe",
    "msi",
    "iso",
    "dmg",
    "pkg",
    "appx",
    "msix",
}

ARCHIVE_EXTENSIONS = {
    "zip",
    "tar",
    "gz",
    "7z",
    "rar",
    "bz2",
    "xz",
}


@dataclass
class ProjectSignature:
    root_path: str
    project_type: str  # software_project, academic_project, certificate_dossier, dataset_collection, media_collection, loose_storage
    indicators_found: list[str] = field(default_factory=list)
    confidence: str = "High"
    recommended_parent_folder: str = ""
    is_codebase: bool = False
    preserve_hierarchy: bool = True
    reason: str = ""


class ProjectDetector:
    """Detects multi-file project boundaries and classifies folder purpose across file trees."""

    def detect_project_in_directory(
        self, dir_path: str | Path, file_names_in_dir: list[str]
    ) -> ProjectSignature | None:
        """Examines the file listing of a directory to check for strong project signatures."""
        dir_p = Path(dir_path)
        dir_name = dir_p.name.lower()
        files_lower_set = {f.lower() for f in file_names_in_dir}

        # 1. Software Codebase Detection
        manifests_found: list[str] = []
        for manifest, (desc, _conf) in PROJECT_MANIFEST_INDICATORS.items():
            if manifest.lower() in files_lower_set:
                manifests_found.append(f"{manifest} ({desc})")

        if manifests_found:
            return ProjectSignature(
                root_path=str(dir_p),
                project_type="software_project",
                indicators_found=manifests_found,
                confidence="High",
                recommended_parent_folder=f"Development/{dir_p.name}",
                is_codebase=True,
                preserve_hierarchy=True,
                reason=f"Detected software project indicators: {', '.join(manifests_found[:3])}. Preserving intact.",
            )

        # 2. Academic Project Detection
        academic_matches = [
            kw
            for kw in ACADEMIC_KEYWORDS
            if kw in dir_name or any(kw in f for f in files_lower_set)
        ]
        if academic_matches:
            return ProjectSignature(
                root_path=str(dir_p),
                project_type="academic_project",
                indicators_found=academic_matches,
                confidence="High" if len(academic_matches) > 1 else "Medium",
                recommended_parent_folder=f"College/{dir_p.name}",
                is_codebase=False,
                preserve_hierarchy=True,
                reason=f"Academic coursework tokens matched: {', '.join(academic_matches)}. Preserving structure.",
            )

        # 3. Certificate / Credential Collection
        cert_matches = [
            kw
            for kw in CERTIFICATE_KEYWORDS
            if kw in dir_name or any(kw in f for f in files_lower_set)
        ]
        if cert_matches:
            return ProjectSignature(
                root_path=str(dir_p),
                project_type="certificate_dossier",
                indicators_found=cert_matches,
                confidence="High",
                recommended_parent_folder="Documents/Certificates",
                is_codebase=False,
                preserve_hierarchy=False,
                reason="Credentials and certificate files detected. Consolidating into Certificates folder.",
            )

        # 4. Dataset Repository
        dataset_files = [
            f for f in file_names_in_dir if f.split(".")[-1].lower() in DATASET_EXTENSIONS
        ]
        if len(dataset_files) >= 3 or (
            "dataset" in dir_name or "data" in dir_name and len(dataset_files) >= 1
        ):
            return ProjectSignature(
                root_path=str(dir_p),
                project_type="dataset_collection",
                indicators_found=dataset_files[:5],
                confidence="High" if len(dataset_files) >= 3 else "Medium",
                recommended_parent_folder=f"Data/{dir_p.name}",
                is_codebase=False,
                preserve_hierarchy=True,
                reason=f"Detected {len(dataset_files)} structured data assets (parquet/csv/h5). Preserving dataset directory.",
            )

        return None

    def classify_file_nature(self, filename: str, rel_path: str = "") -> dict[str, Any]:
        """Classifies individual file purpose (e.g. installer, backup, temporary, archive)."""
        fn_lower = filename.lower()
        ext = fn_lower.split(".")[-1] if "." in fn_lower else ""

        if ext in INSTALLER_EXTENSIONS:
            is_old = "setup" in fn_lower or "install" in fn_lower or "v" in fn_lower
            return {
                "nature": "installer",
                "is_cleanup_candidate": True,
                "reason": "Application installer or setup executable.",
                "confidence": "High" if is_old else "Medium",
            }

        if ext in ARCHIVE_EXTENSIONS:
            return {
                "nature": "archive",
                "is_cleanup_candidate": False,
                "reason": "Compressed archive file.",
                "confidence": "High",
            }

        if ext in {"tmp", "bak", "old", "log", "swp", "dmp"}:
            return {
                "nature": "temporary",
                "is_cleanup_candidate": True,
                "reason": "Temporary, cache, or backup file.",
                "confidence": "High",
            }

        if ext in DATASET_EXTENSIONS:
            return {
                "nature": "dataset",
                "is_cleanup_candidate": False,
                "reason": "Data analytics / ML asset.",
                "confidence": "High",
            }

        return {
            "nature": "general",
            "is_cleanup_candidate": False,
            "reason": "Regular user file.",
            "confidence": "Low",
        }


project_detector = ProjectDetector()
