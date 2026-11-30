"""Relationship Clustering Engine for FileMind Context Analysis (Component F).

Uses graph-connected components and agglomerative threshold clustering to group related files
based on multi-signal evidence without forcing every file into an arbitrary cluster.
"""

from collections import defaultdict
from dataclasses import dataclass, field

from app.services.context.feature_extractor import FileMetadataFeatures
from app.services.context.similarity_engine import PairwiseRelationship


@dataclass
class FileClusterGroup:
    """A detected cluster of related files with shared context and explainable evidence."""

    group_id: str
    group_name: str
    group_type: str  # "project_hierarchy", "personal_collection", "academic_hierarchy", "related_loose_files", "category_group", "ungrouped"
    file_ids: list[int]
    confidence: str  # "High", "Medium", "Low"
    score: float
    explanation: str
    evidence: list[str] = field(default_factory=list)
    suggested_relative_destination: str | None = None
    preserve_existing_folder: bool = False


class RelationshipClusteringEngine:
    """Clusters candidate file pairs into coherent contextual groups."""

    def cluster_relationships(
        self,
        features: list[FileMetadataFeatures],
        relationships: list[PairwiseRelationship],
        similarity_threshold: float = 0.45,
    ) -> list[FileClusterGroup]:
        """Clusters files using thresholded connected components.

        Ungrouped files are left as independent items to prevent forced grouping.
        """
        file_map = {f.file_id: f for f in features}
        adj: dict[int, list[tuple[int, float, list[str]]]] = defaultdict(list)

        # Build adjacency graph from strong relationships
        for rel in relationships:
            if rel.similarity_score >= similarity_threshold and rel.is_strong_relation:
                adj[rel.file1_id].append((rel.file2_id, rel.similarity_score, rel.evidence))
                adj[rel.file2_id].append((rel.file1_id, rel.similarity_score, rel.evidence))

        visited: set[int] = set()
        cluster_groups: list[FileClusterGroup] = []
        cluster_idx = 1

        for f in features:
            fid = f.file_id
            if fid in visited:
                continue

            # Breadth-first traversal to discover component
            component_ids: list[int] = []
            component_evidence: set[str] = set()
            scores: list[float] = []

            queue = [fid]
            visited.add(fid)

            while queue:
                curr = queue.pop(0)
                component_ids.append(curr)
                for neighbor, sim_score, ev_list in adj[curr]:
                    scores.append(sim_score)
                    component_evidence.update(ev_list)
                    if neighbor not in visited:
                        visited.add(neighbor)
                        queue.append(neighbor)

            # If isolated file with no strong relationship
            if len(component_ids) == 1:
                continue

            comp_features = [file_map[cid] for cid in component_ids if cid in file_map]
            avg_score = sum(scores) / len(scores) if scores else 0.5

            # Deduce common group name and type
            common_parents = {cf.parent_directory for cf in comp_features if cf.parent_directory}
            common_prefixes = {cf.common_prefix for cf in comp_features if cf.common_prefix}

            if len(common_parents) == 1:
                pname = next(iter(common_parents))
                group_name = pname
                group_type = "shared_parent_group"
                explanation = f"Files belong together in existing folder '{pname}' based on shared parent context."
            elif len(common_prefixes) == 1:
                pr = next(iter(common_prefixes)).title()
                group_name = f"{pr} Project"
                group_type = "related_loose_files"
                explanation = (
                    f"Files share project identifier '{pr}' across filenames and metadata."
                )
            else:
                group_name = f"Related Group {cluster_idx}"
                group_type = "related_loose_files"
                explanation = "Files exhibit high semantic and lexical relationship scores."

            confidence = "High" if avg_score >= 0.75 else ("Medium" if avg_score >= 0.55 else "Low")

            cluster_groups.append(
                FileClusterGroup(
                    group_id=f"grp_{cluster_idx}",
                    group_name=group_name,
                    group_type=group_type,
                    file_ids=component_ids,
                    confidence=confidence,
                    score=avg_score,
                    explanation=explanation,
                    evidence=sorted(component_evidence),
                )
            )
            cluster_idx += 1

        return cluster_groups


clustering_engine = RelationshipClusteringEngine()
