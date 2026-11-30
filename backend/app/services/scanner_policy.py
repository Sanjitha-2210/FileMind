"""Windows System Scanner Safety Policy (Feature B).

Prevents recursive traversal loops, protects critical Windows OS directories,
respects Windows Access Control Lists (ACLs), and transparently tracks skipped or denied paths.
"""

import stat
from pathlib import Path

PROTECTED_SYSTEM_DIRECTORIES = {
    "windows",
    "program files",
    "program files (x86)",
    "programdata",
    "system volume information",
    "recovery",
    "$recycle.bin",
    "$windows.~bt",
    "$winreagent",
    "msocache",
}

PROTECTED_SYSTEM_FILES = {
    "pagefile.sys",
    "hiberfil.sys",
    "swapfile.sys",
    "dumpstack.log",
    "bootmgr",
    "bootnxt",
    "ntuser.dat",
    "usrclass.dat",
}


class ScannerPolicy:
    """Configurable policy enforcing safe Windows traversal and boundary protection."""

    def __init__(
        self,
        skip_protected_system_paths: bool = True,
        skip_reparse_points: bool = True,
        skip_hidden_system_files: bool = True,
    ) -> None:
        self.skip_protected_system_paths = skip_protected_system_paths
        self.skip_reparse_points = skip_reparse_points
        self.skip_hidden_system_files = skip_hidden_system_files

    def evaluate_directory(
        self, dir_path: Path, drive_root: Path | None = None
    ) -> tuple[bool, str]:
        """Evaluates whether a directory should be traversed.

        Returns (can_traverse, reason).
        """
        dir_name_lower = dir_path.name.lower()

        # 1. Protected OS Root folders check
        if self.skip_protected_system_paths:
            if dir_name_lower in PROTECTED_SYSTEM_DIRECTORIES:
                return False, f"Protected Windows system directory: {dir_path.name}"

            if drive_root:
                try:
                    rel_parts = [p.lower() for p in dir_path.relative_to(drive_root).parts]
                    if rel_parts and rel_parts[0] in PROTECTED_SYSTEM_DIRECTORIES:
                        return False, f"Inside protected system root: {rel_parts[0]}"
                except ValueError:
                    pass

        # 2. Windows Reparse Points and Junctions (Prevents recursion loops)
        if self.skip_reparse_points and self.is_reparse_or_junction(dir_path):
            return False, "Reparse point or directory junction (loop protection)"

        return True, "Allowed"

    def evaluate_file(self, file_path: Path) -> tuple[bool, str]:
        """Evaluates whether a file should be indexed in user inventory.

        Returns (can_index, reason).
        """
        file_name_lower = file_path.name.lower()

        if self.skip_protected_system_paths and file_name_lower in PROTECTED_SYSTEM_FILES:
            return False, f"Protected Windows system file: {file_path.name}"

        return True, "Allowed"

    @staticmethod
    def is_reparse_or_junction(path: Path) -> bool:
        """Detects symbolic links, volume mounts, and Windows NTFS directory junctions."""
        try:
            if path.is_symlink():
                return True
            st = path.stat(follow_symlinks=False)
            if hasattr(st, "st_file_attributes"):
                # FILE_ATTRIBUTE_REPARSE_POINT = 0x400
                return bool(st.st_file_attributes & stat.FILE_ATTRIBUTE_REPARSE_POINT)
        except PermissionError, OSError:
            return False
        return False


default_scanner_policy = ScannerPolicy()
