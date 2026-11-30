"""File type categorization mapping for FileMind."""

from typing import Final

# Mapping of file extensions (lowercase, without leading dot) to category name
EXTENSION_CATEGORIES: Final[dict[str, str]] = {
    # Documents
    "pdf": "Documents",
    "doc": "Documents",
    "docx": "Documents",
    "txt": "Documents",
    "rtf": "Documents",
    "ppt": "Documents",
    "pptx": "Documents",
    "xls": "Documents",
    "xlsx": "Documents",
    "csv": "Documents",
    "odt": "Documents",
    "ods": "Documents",
    "odp": "Documents",
    "md": "Documents",
    # Images
    "jpg": "Images",
    "jpeg": "Images",
    "png": "Images",
    "gif": "Images",
    "webp": "Images",
    "bmp": "Images",
    "svg": "Images",
    "heic": "Images",
    "tiff": "Images",
    "ico": "Images",
    # Videos
    "mp4": "Videos",
    "mkv": "Videos",
    "avi": "Videos",
    "mov": "Videos",
    "webm": "Videos",
    "wmv": "Videos",
    "flv": "Videos",
    # Audio
    "mp3": "Audio",
    "wav": "Audio",
    "aac": "Audio",
    "flac": "Audio",
    "m4a": "Audio",
    "ogg": "Audio",
    "wma": "Audio",
    # Archives
    "zip": "Archives",
    "rar": "Archives",
    "7z": "Archives",
    "tar": "Archives",
    "gz": "Archives",
    "bz2": "Archives",
    "xz": "Archives",
    # Development
    "py": "Development",
    "js": "Development",
    "ts": "Development",
    "tsx": "Development",
    "jsx": "Development",
    "html": "Development",
    "css": "Development",
    "scss": "Development",
    "java": "Development",
    "cpp": "Development",
    "c": "Development",
    "h": "Development",
    "hpp": "Development",
    "rs": "Development",
    "json": "Development",
    "yaml": "Development",
    "yml": "Development",
    "toml": "Development",
    "sql": "Development",
    "sh": "Development",
    "bat": "Development",
    "ps1": "Development",
    "go": "Development",
    "rb": "Development",
    "php": "Development",
}

DEFAULT_CATEGORY: Final[str] = "Other"


def classify_extension(ext: str | None) -> str:
    """Classifies a file extension into a FileMind category."""
    if not ext:
        return DEFAULT_CATEGORY
    clean_ext = ext.lstrip(".").lower()
    return EXTENSION_CATEGORIES.get(clean_ext, DEFAULT_CATEGORY)
