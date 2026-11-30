"""Granular file classification engine for FileMind (Component B).

Classifies files into descriptive categories without coupling directly to destination paths.
"""

from typing import Final

# Granular classification mapping
CATEGORIES: Final[dict[str, str]] = {
    # Documents
    "pdf": "Documents",
    "doc": "Documents",
    "docx": "Documents",
    "txt": "Documents",
    "rtf": "Documents",
    "odt": "Documents",
    "md": "Documents",
    "tex": "Documents",
    # Spreadsheets
    "xls": "Spreadsheets",
    "xlsx": "Spreadsheets",
    "csv": "Spreadsheets",
    "tsv": "Spreadsheets",
    "ods": "Spreadsheets",
    # Presentations
    "ppt": "Presentations",
    "pptx": "Presentations",
    "odp": "Presentations",
    "key": "Presentations",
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
    "raw": "Images",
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
    # Executables & Installers
    "exe": "Executables",
    "msi": "Executables",
    "dll": "Executables",
    "bin": "Executables",
    "iso": "Executables",
}

DEFAULT_CATEGORY: Final[str] = "Other"


def classify_file_type(extension: str | None) -> str:
    """Classifies a file extension into its descriptive functional category.

    Separate from organization logic: a file classified as 'Documents'
    is NOT automatically forced into a 'Documents' destination folder.
    """
    if not extension:
        return DEFAULT_CATEGORY
    clean = extension.lstrip(".").lower()
    return CATEGORIES.get(clean, DEFAULT_CATEGORY)
