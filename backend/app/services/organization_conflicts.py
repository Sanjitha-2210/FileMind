"""Windows path and filename conflict detection service."""

import re
from pathlib import Path

# Reserved Windows file names that cannot be used as file or folder names
WINDOWS_RESERVED_NAMES = {
    "CON",
    "PRN",
    "AUX",
    "NUL",
    "COM1",
    "COM2",
    "COM3",
    "COM4",
    "COM5",
    "COM6",
    "COM7",
    "COM8",
    "COM9",
    "LPT1",
    "LPT2",
    "LPT3",
    "LPT4",
    "LPT5",
    "LPT6",
    "LPT7",
    "LPT8",
    "LPT9",
}

# Invalid characters in Windows file/directory names: < > : " / \ | ? *
INVALID_CHARS_PATTERN = re.compile(r'[<>:"/\\|?*]')


def is_valid_windows_filename(filename: str) -> bool:
    """Checks if a single filename complies with Windows naming constraints."""
    if not filename or len(filename.strip()) == 0:
        return False
    # Check for reserved characters
    if INVALID_CHARS_PATTERN.search(filename):
        return False
    # Check for trailing dots or spaces which Windows forbids
    if filename.endswith(".") or filename.endswith(" "):
        return False
    # Check against reserved device names (e.g. CON.txt or NUL)
    stem = Path(filename).stem.upper()
    return stem not in WINDOWS_RESERVED_NAMES


def is_within_root(destination_path: Path, root_path: Path) -> bool:
    """Ensures the canonical destination remains strictly inside the scan root."""
    try:
        resolved_dest = destination_path.resolve()
        resolved_root = root_path.resolve()
        # On Windows, path comparisons should consider drive case
        return resolved_dest == resolved_root or resolved_root in resolved_dest.parents
    except Exception:
        return False


def check_entry_conflict(
    proposed_destination: Path,
    root_path: Path,
    seen_destinations: set[str],
    source_path: Path | None = None,
) -> tuple[str, str | None]:
    """Evaluates potential conflicts for a proposed destination path.

    Returns:
        (conflict_status, conflict_warning_message)
    """
    dest_str = str(proposed_destination)
    norm_key = dest_str.lower()

    # 1. Boundary check: Destination outside scan root
    if not is_within_root(proposed_destination, root_path):
        return "outside_scan_root", "Proposed destination is outside the selected scan root."

    # 2. Path length check (Windows MAX_PATH standard is 260 chars)
    if len(dest_str) > 255:
        return (
            "path_too_long",
            f"Destination path length ({len(dest_str)}) exceeds safe Windows limit (255 chars).",
        )

    # 3. Filename validity check
    filename = proposed_destination.name
    if not is_valid_windows_filename(filename):
        return (
            "invalid_filename",
            f"'{filename}' contains characters or patterns invalid in Windows.",
        )

    # 4. In-plan duplicate destination check (case-insensitive Windows matching)
    if norm_key in seen_destinations:
        return (
            "duplicate_destination",
            "Another file in this plan is proposed for the exact same destination.",
        )

    # 5. Check if destination already exists on disk as a different file
    if proposed_destination.exists():
        if source_path and proposed_destination.resolve() == source_path.resolve():
            # Already in its current location
            return "no_conflict", None
        return "existing_file", "A file already exists at this destination path."

    # 6. Check if source file actually exists on disk (has it moved/deleted since scan?)
    if source_path and not source_path.exists():
        return "source_missing", "Original source file no longer exists at scanned location."

    # Record destination for collision detection across plan
    seen_destinations.add(norm_key)
    return "no_conflict", None
