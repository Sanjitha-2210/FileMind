"""Intelligent organization analysis service for scanned files.

Integrates metadata extraction, semantic embeddings, candidate similarity, clustering,
and context relationship analysis.
"""

import logging
from dataclasses import dataclass
from pathlib import Path

from app.models.scan import ScannedFile
from app.services.context.clustering_engine import FileClusterGroup
from app.services.context.feature_extractor import feature_extractor
from app.services.context.relationship_engine import context_engine
from app.services.organization_conflicts import check_entry_conflict

logger = logging.getLogger(__name__)


@dataclass
class RecommendationResult:
    """Carries the outcome of an organization recommendation."""

    scanned_file_id: int
    original_path: str
    proposed_path: str
    category: str
    reason: str
    confidence: str  # High, Medium, Low
    conflict_status: str
    warning_message: str | None
    evidence: list[str]
    group_name: str | None = None


class OrganizationEngine:
    """Analyzes real scanned file collections and derives contextual organization decisions."""

    def analyze_scan_context(
        self,
        files: list[ScannedFile],
        root_path: Path,
        seen_destinations: set[str],
    ) -> tuple[list[FileClusterGroup], list[RecommendationResult]]:
        """Executes full context-aware analysis across the file collection."""
        # 1. Feature extraction
        features = feature_extractor.extract_batch(files)

        # 2. Context relationship detection & clustering
        cluster_groups, decisions = context_engine.analyze_collection(features, str(root_path))
        decision_map = {d.file_id: d for d in decisions}

        results: list[RecommendationResult] = []

        for f in files:
            dec = decision_map.get(f.id)
            if dec:
                dest_rel = dec.proposed_relative_path
                category = dec.group_name
                reason = dec.reason
                confidence = dec.confidence
                evidence = dec.evidence
                grp_name = dec.group_name
            else:
                dest_rel = f.name
                category = f.file_type
                reason = f"Maintained in {f.file_type}."
                confidence = "Medium"
                evidence = []
                grp_name = None

            full_proposed = root_path / Path(dest_rel)
            full_original = root_path / Path(f.relative_path)

            conflict_status, warning = check_entry_conflict(
                proposed_destination=full_proposed,
                root_path=root_path,
                seen_destinations=seen_destinations,
                source_path=full_original,
            )

            results.append(
                RecommendationResult(
                    scanned_file_id=f.id,
                    original_path=f.relative_path,
                    proposed_path=dest_rel,
                    category=category,
                    reason=reason,
                    confidence=confidence,
                    conflict_status=conflict_status,
                    warning_message=warning,
                    evidence=evidence,
                    group_name=grp_name,
                )
            )

        return cluster_groups, results

    def analyze_file(
        self,
        file: ScannedFile,
        root_path: Path,
        seen_destinations: set[str],
    ) -> RecommendationResult:
        """Single-file fallback analysis preserving backward compatibility."""
        _, results = self.analyze_scan_context([file], root_path, seen_destinations)
        return results[0]


organization_engine = OrganizationEngine()
