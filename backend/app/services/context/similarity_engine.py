"""Candidate generation, cosine similarity, and multi-signal relationship scoring (Component D).

Combines semantic embedding vectors with structural, lexical, and metadata signals
to produce explainable evidence without unrestricted O(n²) all-pairs comparisons.
"""

import math
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass

from app.services.context.feature_extractor import FileMetadataFeatures


@dataclass(slots=True)
class PairwiseRelationship:
    """Represents a scored relationship between two files with explainable evidence."""

    file1_id: int
    file2_id: int
    similarity_score: float
    evidence: list[str]
    is_strong_relation: bool


def compute_cosine_similarity(vec1: Sequence[float], vec2: Sequence[float]) -> float:
    """Computes cosine similarity between two numeric vectors.

    Safe, pure-Python calculation with zero external dependency requirement.
    """
    if len(vec1) != len(vec2) or not vec1:
        return 0.0

    dot = 0.0
    norm1 = 0.0
    norm2 = 0.0

    for a, b in zip(vec1, vec2):
        dot += a * b
        norm1 += a * a
        norm2 += b * b

    denom = math.sqrt(norm1) * math.sqrt(norm2)
    if denom <= 1e-9:
        return 0.0

    val = dot / denom
    # Clamp to [-1.0, 1.0]
    return max(-1.0, min(1.0, val))


class SimilarityEngine:
    """Manages candidate generation and multi-evidence similarity scoring."""

    def generate_candidate_pairs(
        self, features: list[FileMetadataFeatures]
    ) -> list[tuple[FileMetadataFeatures, FileMetadataFeatures]]:
        """Prunes all-pairs space using inverted indexing on prefixes, parents, and tokens.

        Prevents quadratic O(n²) scaling on large file collections.
        """
        pair_set: set[tuple[int, int]] = set()
        file_map = {f.file_id: f for f in features}

        # Index by parent directory
        by_parent: dict[str, list[int]] = defaultdict(list)
        # Index by common filename prefix
        by_prefix: dict[str, list[int]] = defaultdict(list)
        # Index by meaningful tokens
        by_token: dict[str, list[int]] = defaultdict(list)

        for f in features:
            if f.parent_directory:
                by_parent[f.parent_directory.lower()].append(f.file_id)
            if f.common_prefix:
                by_prefix[f.common_prefix.lower()].append(f.file_id)
            for t in f.tokens:
                if len(t) >= 3:
                    by_token[t.lower()].append(f.file_id)

        # 1. Candidate links from shared parent directory
        for p_ids in by_parent.values():
            if 1 < len(p_ids) <= 200:
                for i in range(len(p_ids)):
                    for j in range(i + 1, len(p_ids)):
                        pair_set.add((min(p_ids[i], p_ids[j]), max(p_ids[i], p_ids[j])))

        # 2. Candidate links from shared common prefix / project identifier
        for pr_ids in by_prefix.values():
            if 1 < len(pr_ids) <= 100:
                for i in range(len(pr_ids)):
                    for j in range(i + 1, len(pr_ids)):
                        pair_set.add((min(pr_ids[i], pr_ids[j]), max(pr_ids[i], pr_ids[j])))

        # 3. Candidate links from shared distinctive tokens
        for t_ids in by_token.values():
            if 1 < len(t_ids) <= 50:
                for i in range(len(t_ids)):
                    for j in range(i + 1, len(t_ids)):
                        pair_set.add((min(t_ids[i], t_ids[j]), max(t_ids[i], t_ids[j])))

        # Return resolved feature pairs
        return [
            (file_map[fid1], file_map[fid2])
            for fid1, fid2 in pair_set
            if fid1 in file_map and fid2 in file_map
        ]

    def score_pair(
        self,
        f1: FileMetadataFeatures,
        f2: FileMetadataFeatures,
        emb1: list[float],
        emb2: list[float],
    ) -> PairwiseRelationship:
        """Computes multi-signal calibrated relationship score between two files."""
        evidence: list[str] = []
        score = 0.0

        # 1. Semantic Embedding Cosine Similarity (Weight: 0.30)
        cos_sim = compute_cosine_similarity(emb1, emb2)
        if cos_sim > 0.15:
            score += cos_sim * 0.30
            evidence.append(f"Semantic metadata similarity {cos_sim:.2f}")

        # 2. Shared Parent Directory (Weight: 0.25)
        if (
            f1.parent_directory
            and f2.parent_directory
            and f1.parent_directory.lower() == f2.parent_directory.lower()
        ):
            score += 0.25
            evidence.append(f"Shared parent folder '{f1.parent_directory}'")

        # 3. Shared Common Prefix / Project Identifier (Weight: 0.35)
        if (
            f1.common_prefix
            and f2.common_prefix
            and f1.common_prefix.lower() == f2.common_prefix.lower()
        ):
            score += 0.35
            evidence.append(f"Shared project prefix '{f1.common_prefix}'")

        # 4. Lexical Token Overlap (Weight: 0.15)
        shared_tokens = set(f1.tokens) & set(f2.tokens)
        if shared_tokens:
            overlap_score = min(0.15, len(shared_tokens) * 0.075)
            score += overlap_score
            evidence.append(f"Shared keywords: {', '.join(sorted(shared_tokens))}")

        # 5. Timestamp and Version Association (Weight: 0.05)
        if f1.version_tag and f2.version_tag:
            score += 0.05
            evidence.append(f"Version progression ({f1.version_tag} -> {f2.version_tag})")

        normalized_score = min(1.0, max(0.0, score))
        is_strong = normalized_score >= 0.45

        return PairwiseRelationship(
            file1_id=f1.file_id,
            file2_id=f2.file_id,
            similarity_score=normalized_score,
            evidence=evidence,
            is_strong_relation=is_strong,
        )


similarity_engine = SimilarityEngine()
