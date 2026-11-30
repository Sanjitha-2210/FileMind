"""Metadata Feature Extractor for FileMind Context Analysis (Component A).

Extracts normalized, sanitized features from scanned file metadata without accessing
personal file contents.
"""

import re
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import PurePath, PureWindowsPath

from app.models.scan import ScannedFile
from app.services.context.classifier import classify_file_type

# Common version indicator patterns (matching after underscores, dashes, spaces or word start)
VERSION_PATTERN = re.compile(
    r"(?:^|[_\-\s])(v\d+(?:\.\d+)?|ver\d+|draft|final|revised|backup|copy|\d{4}-\d{2}-\d{2})(?:$|[_\-\s])",
    re.IGNORECASE,
)

# Token split pattern: split on underscores, hyphens, dots, spaces, camelCase transitions
TOKEN_SPLIT_PATTERN = re.compile(r"[_\-\.\s]+|(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])")

# Common stop tokens to ignore when finding project identifiers
STOP_TOKENS = {
    "the",
    "a",
    "an",
    "and",
    "or",
    "of",
    "in",
    "to",
    "for",
    "with",
    "on",
    "at",
    "by",
    "from",
    "file",
    "document",
    "new",
    "untitled",
    "copy",
    "test",
}


@dataclass(slots=True)
class FileMetadataFeatures:
    """Extracted normalized metadata features for a single scanned file."""

    file_id: int
    raw_name: str
    normalized_name: str
    extension: str
    category: str
    stem: str
    tokens: list[str]
    version_tag: str | None
    parent_directory: str
    ancestor_directories: list[str]
    relative_path_components: list[str]
    folder_depth: int
    size_bytes: int
    created_at: datetime | None
    modified_at: datetime | None
    common_prefix: str | None = None
    embedding_text: str = field(init=False)

    def __post_init__(self) -> None:
        """Constructs sanitized semantic description string for embedding model."""
        parent_context = (
            f"in folder '{self.parent_directory}'" if self.parent_directory else "at root"
        )
        meaningful_tokens = " ".join([t for t in self.tokens if t not in STOP_TOKENS])
        self.embedding_text = f"{meaningful_tokens} ({self.category}, {parent_context})".strip()


class MetadataFeatureExtractor:
    """Extracts sanitized features for clustering, similarity, and relationship detection."""

    def extract_features(self, file: ScannedFile) -> FileMetadataFeatures:
        """Extracts normalized features from a ScannedFile model instance."""
        p = PureWindowsPath(file.relative_path)
        raw_name = file.name or p.name
        ext = (file.extension or p.suffix.lstrip(".")).lower()
        stem = PurePath(raw_name).stem if "." in raw_name else raw_name

        # 1. Normalize name and extract chunks and sub-tokens
        normalized_name = raw_name.lower().strip()
        chunks = [c.lower() for c in re.split(r"[_\-\s\.]+", stem) if c and len(c) > 1]
        sub_tokens = [
            t.lower()
            for t in TOKEN_SPLIT_PATTERN.split(stem)
            if t and len(t) > 1 and not t.isdigit()
        ]
        tokens = list(dict.fromkeys(chunks + sub_tokens))

        # 2. Extract version indicators
        version_match = VERSION_PATTERN.search(stem)
        version_tag = version_match.group(1).lower() if version_match else None

        # 3. Path components and ancestor analysis
        parts = list(p.parts)
        # Exclude the file itself from folder components
        folder_parts = parts[:-1] if len(parts) > 1 else []
        parent_dir = folder_parts[-1] if folder_parts else ""
        ancestors = folder_parts[:-1] if len(folder_parts) > 1 else []
        folder_depth = len(folder_parts)

        # 4. Common identifier / prefix extraction
        # e.g. "TourEzy_Report.docx" -> prefix "tourezy"
        prefix_candidate = None
        if "_" in stem or "-" in stem:
            first_chunk = re.split(r"[_\-]", stem)[0].strip()
            if len(first_chunk) >= 3 and not first_chunk.isdigit():
                prefix_candidate = first_chunk.lower()

        # 5. Granular functional category
        category = classify_file_type(ext)

        return FileMetadataFeatures(
            file_id=file.id,
            raw_name=raw_name,
            normalized_name=normalized_name,
            extension=ext,
            category=category,
            stem=stem,
            tokens=tokens,
            version_tag=version_tag,
            parent_directory=parent_dir,
            ancestor_directories=ancestors,
            relative_path_components=folder_parts,
            folder_depth=folder_depth,
            size_bytes=file.size_bytes or 0,
            created_at=file.created_at,
            modified_at=file.modified_at,
            common_prefix=prefix_candidate,
        )

    def extract_batch(self, files: list[ScannedFile]) -> list[FileMetadataFeatures]:
        """Batch extraction of metadata features."""
        return [self.extract_features(f) for f in files]


feature_extractor = MetadataFeatureExtractor()
