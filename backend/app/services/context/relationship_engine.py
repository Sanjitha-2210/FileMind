"""Context Relationship Engine for FileMind (Component E).

Detects structured context patterns:
1. Personal collections (e.g. San_details/ with mixed files -> Preserve folder, do not separate by extension).
2. Existing project hierarchies (e.g. TourEzy/ -> Preserve structure).
3. Academic collections (e.g. College/Semester_1/ -> Preserve hierarchy).
4. Related loose files (e.g. Project_Report.pdf, Project_Code.py -> Group into common project directory).
5. Unrelated loose files (e.g. Downloads/ -> Categorize into functional destination).
6. Ambiguous files (mark for human review or optional Ollama).
"""

import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import PureWindowsPath

from app.services.context.clustering_engine import FileClusterGroup, clustering_engine
from app.services.context.embedding_engine import embedding_engine
from app.services.context.feature_extractor import FileMetadataFeatures
from app.services.context.similarity_engine import similarity_engine

# Known collection indicators in directory names
PERSONAL_COLLECTION_TOKENS = {
    "details",
    "personal",
    "docs",
    "documents",
    "identity",
    "profile",
    "kyc",
    "records",
}
PROJECT_FOLDER_TOKENS = {
    "src",
    "backend",
    "frontend",
    "research",
    "app",
    "build",
    "dist",
    "components",
}
ACADEMIC_FOLDER_TOKENS = {
    "semester",
    "sem",
    "college",
    "university",
    "assignments",
    "courses",
    "lectures",
    "notes",
}


@dataclass
class ContextDecision:
    """Decision made for an individual file or directory."""

    file_id: int
    strategy: str  # "preserve_existing", "group_related", "categorize_loose", "needs_review"
    group_name: str
    proposed_relative_path: str
    reason: str
    evidence: list[str]
    confidence: str  # "High", "Medium", "Low"
    requires_human_review: bool
    ambiguous: bool = False


class ContextRelationshipEngine:
    """High-level contextual relationship detector across file collections."""

    def analyze_collection(
        self,
        features: list[FileMetadataFeatures],
        root_path: str,
    ) -> tuple[list[FileClusterGroup], list[ContextDecision]]:
        """Analyzes all scanned files to detect context groups, hierarchies, and organization decisions."""
        decisions: list[ContextDecision] = []

        # 1. Group by existing parent directory
        by_parent: dict[str, list[FileMetadataFeatures]] = defaultdict(list)
        loose_files: list[FileMetadataFeatures] = []

        for f in features:
            if f.parent_directory:
                by_parent[f.parent_directory].append(f)
            else:
                loose_files.append(f)

        preserved_file_ids: set[int] = set()
        cluster_groups: list[FileClusterGroup] = []

        # --- Check 1: Existing Meaningful Directories (Preservation Rules) ---
        for parent_name, dir_files in by_parent.items():
            parent_lower = parent_name.lower()
            parent_tokens = set(re.split(r"[_\-\s]+", parent_lower))

            # Case A: Personal Collection (e.g. San_details/ with Resume, Photo, Certificate, ID)
            # Mixed extensions that belong to a single person/theme should NOT be split!
            has_personal_tokens = bool(parent_tokens & PERSONAL_COLLECTION_TOKENS)
            is_mixed_personal = has_personal_tokens or ("details" in parent_lower)

            if is_mixed_personal:
                for df in dir_files:
                    preserved_file_ids.add(df.file_id)
                    decisions.append(
                        ContextDecision(
                            file_id=df.file_id,
                            strategy="preserve_existing",
                            group_name=parent_name,
                            proposed_relative_path=str(
                                PureWindowsPath(df.raw_name)
                                if not df.relative_path_components
                                else PureWindowsPath(*df.relative_path_components, df.raw_name)
                            ),
                            reason=f"Preserved personal collection folder '{parent_name}'. Mixed document & media files kept together.",
                            evidence=[
                                f"Parent folder '{parent_name}' recognized as personal collection",
                                "Maintains file cohesion",
                            ],
                            confidence="High",
                            requires_human_review=False,
                        )
                    )
                cluster_groups.append(
                    FileClusterGroup(
                        group_id=f"pres_{parent_lower}",
                        group_name=f"{parent_name} (Personal Collection)",
                        group_type="personal_collection",
                        file_ids=[df.file_id for df in dir_files],
                        confidence="High",
                        score=0.95,
                        explanation=f"Preserved folder '{parent_name}' intact without separating by file type.",
                        evidence=[
                            f"Detected personal collection tokens: {', '.join(parent_tokens & PERSONAL_COLLECTION_TOKENS)}"
                        ],
                        preserve_existing_folder=True,
                    )
                )
                continue

            # Case B: Existing Project Hierarchy (e.g. TourEzy/ with Backend, Frontend, README)
            has_code_or_build = any(
                df.category == "Development" or df.raw_name.lower().startswith("readme")
                for df in dir_files
            )
            has_project_ancestor = any(
                bool(set(re.split(r"[_\-\s]+", a.lower())) & PROJECT_FOLDER_TOKENS)
                for df in dir_files
                for a in df.ancestor_directories
            )

            if has_code_or_build or has_project_ancestor:
                for df in dir_files:
                    preserved_file_ids.add(df.file_id)
                    decisions.append(
                        ContextDecision(
                            file_id=df.file_id,
                            strategy="preserve_existing",
                            group_name=parent_name,
                            proposed_relative_path=str(
                                PureWindowsPath(*df.relative_path_components, df.raw_name)
                            ),
                            reason=f"Preserved project hierarchy folder '{parent_name}'. Software & research files maintained.",
                            evidence=[
                                f"Active project folder '{parent_name}' with code and project assets",
                                "Preserves source structure",
                            ],
                            confidence="High",
                            requires_human_review=False,
                        )
                    )
                cluster_groups.append(
                    FileClusterGroup(
                        group_id=f"proj_{parent_lower}",
                        group_name=f"{parent_name} (Project Hierarchy)",
                        group_type="project_hierarchy",
                        file_ids=[df.file_id for df in dir_files],
                        confidence="High",
                        score=0.90,
                        explanation=f"Preserved software/project hierarchy '{parent_name}' intact.",
                        evidence=["Code files and project documentation detected"],
                        preserve_existing_folder=True,
                    )
                )
                continue

            # Case C: Academic Hierarchy (e.g. College/Semester_1/Assignments/)
            has_academic = bool(parent_tokens & ACADEMIC_FOLDER_TOKENS) or any(
                bool(set(re.split(r"[_\-\s]+", a.lower())) & ACADEMIC_FOLDER_TOKENS)
                for df in dir_files
                for a in df.ancestor_directories
            )
            if has_academic:
                for df in dir_files:
                    preserved_file_ids.add(df.file_id)
                    decisions.append(
                        ContextDecision(
                            file_id=df.file_id,
                            strategy="preserve_existing",
                            group_name=parent_name,
                            proposed_relative_path=str(
                                PureWindowsPath(*df.relative_path_components, df.raw_name)
                            ),
                            reason=f"Preserved academic hierarchy '{parent_name}'.",
                            evidence=["Academic semester / assignment structure detected"],
                            confidence="High",
                            requires_human_review=False,
                        )
                    )
                cluster_groups.append(
                    FileClusterGroup(
                        group_id=f"acad_{parent_lower}",
                        group_name=f"{parent_name} (Academic Collection)",
                        group_type="academic_hierarchy",
                        file_ids=[df.file_id for df in dir_files],
                        confidence="High",
                        score=0.92,
                        explanation=f"Preserved academic course hierarchy '{parent_name}'.",
                        evidence=["Recognized semester/assignment path context"],
                        preserve_existing_folder=True,
                    )
                )
                continue

        # --- Check 2: Related Loose Files & Embeddings ---
        # Files that were not part of preserved collections
        remaining_files = [f for f in features if f.file_id not in preserved_file_ids]

        # Generate semantic embeddings for remaining files
        texts_to_embed = [f.embedding_text for f in remaining_files]
        embeddings = embedding_engine.embed_batch(texts_to_embed)
        emb_map = {f.file_id: emb for f, emb in zip(remaining_files, embeddings)}

        # Generate candidate pairs and score relationships
        pairs = similarity_engine.generate_candidate_pairs(remaining_files)
        pair_relationships = [
            similarity_engine.score_pair(f1, f2, emb_map[f1.file_id], emb_map[f2.file_id])
            for f1, f2 in pairs
        ]

        # Cluster relationships into groups
        ml_clusters = clustering_engine.cluster_relationships(
            remaining_files, pair_relationships, similarity_threshold=0.45
        )
        cluster_groups.extend(ml_clusters)

        clustered_fids: set[int] = set()
        for grp in ml_clusters:
            # Common destination folder for this cluster group
            dest_folder = grp.group_name.replace(" ", "_")
            for fid in grp.file_ids:
                clustered_fids.add(fid)
                f_item = next(f for f in remaining_files if f.file_id == fid)
                target_rel = str(PureWindowsPath(dest_folder, f_item.raw_name))
                decisions.append(
                    ContextDecision(
                        file_id=fid,
                        strategy="group_related",
                        group_name=grp.group_name,
                        proposed_relative_path=target_rel,
                        reason=f"Grouped into '{dest_folder}'. {grp.explanation}",
                        evidence=grp.evidence,
                        confidence=grp.confidence,
                        requires_human_review=(grp.confidence == "Low"),
                    )
                )

        # --- Check 3: Truly Loose / Unrelated Files (e.g. Downloads content) ---
        for f in remaining_files:
            if f.file_id in clustered_fids:
                continue

            token_set = set(f.tokens)

            # Contextual keywords for loose files
            if token_set & {
                "assignment",
                "homework",
                "lecture",
                "syllabus",
                "exam",
                "cs101",
                "coursework",
            }:
                cat = "College"
                target_rel = str(PureWindowsPath("College", "Assignments", f.raw_name))
                decisions.append(
                    ContextDecision(
                        file_id=f.file_id,
                        strategy="categorize_loose",
                        group_name=cat,
                        proposed_relative_path=target_rel,
                        reason="Identified as academic coursework or college assignment.",
                        evidence=["Filename contains coursework or academic identifier"],
                        confidence="High",
                        requires_human_review=False,
                    )
                )
            elif token_set & {"resume", "cv", "passport", "tax", "medical", "insurance"}:
                cat = "Personal"
                sub = "Career" if token_set & {"resume", "cv"} else "Records"
                target_rel = str(PureWindowsPath("Personal", sub, f.raw_name))
                decisions.append(
                    ContextDecision(
                        file_id=f.file_id,
                        strategy="categorize_loose",
                        group_name=cat,
                        proposed_relative_path=target_rel,
                        reason=f"Identified as personal credential or {sub.lower()} document.",
                        evidence=["Filename contains personal identity or career keywords"],
                        confidence="High",
                        requires_human_review=False,
                    )
                )
            elif f.category == "Images" and (
                token_set & {"screenshot", "capture"} or f.stem.lower().startswith("scr_")
            ):
                cat = "Images"
                target_rel = str(PureWindowsPath("Images", "Screenshots", f.raw_name))
                decisions.append(
                    ContextDecision(
                        file_id=f.file_id,
                        strategy="categorize_loose",
                        group_name=cat,
                        proposed_relative_path=target_rel,
                        reason="Filename pattern indicates a screen capture.",
                        evidence=["Image recognized as screenshot"],
                        confidence="High",
                        requires_human_review=False,
                    )
                )
            elif token_set & {"invoice", "receipt", "contract", "salary", "timesheet"}:
                cat = "Work"
                target_rel = str(PureWindowsPath("Work", "Finance", f.raw_name))
                decisions.append(
                    ContextDecision(
                        file_id=f.file_id,
                        strategy="categorize_loose",
                        group_name=cat,
                        proposed_relative_path=target_rel,
                        reason="Filename keywords indicate workplace or financial record.",
                        evidence=["Workplace or financial keywords detected"],
                        confidence="High",
                        requires_human_review=False,
                    )
                )
            else:
                cat = f.category
                is_ambiguous = (
                    cat == "Other"
                    or len(f.tokens) == 0
                    or all(t in {"file", "untitled", "test", "doc"} for t in f.tokens)
                )

                dest_folder = cat
                target_rel = str(PureWindowsPath(dest_folder, f.raw_name))

                if is_ambiguous:
                    decisions.append(
                        ContextDecision(
                            file_id=f.file_id,
                            strategy="needs_review",
                            group_name="Needs Review",
                            proposed_relative_path=str(PureWindowsPath("Needs_Review", f.raw_name)),
                            reason="Ambiguous filename and context. Flagged for human review.",
                            evidence=[
                                "Uncertain filename pattern",
                                f"Category '{cat}' without strong context",
                            ],
                            confidence="Low",
                            requires_human_review=True,
                            ambiguous=True,
                        )
                    )
                else:
                    decisions.append(
                        ContextDecision(
                            file_id=f.file_id,
                            strategy="categorize_loose",
                            group_name=cat,
                            proposed_relative_path=target_rel,
                            reason=f"Organized into '{dest_folder}' based on functional {cat} file type.",
                            evidence=[f"File extension '.{f.extension}' classified as {cat}"],
                            confidence="Medium",
                            requires_human_review=False,
                        )
                    )

        return cluster_groups, decisions


context_engine = ContextRelationshipEngine()
