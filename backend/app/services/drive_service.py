"""Whole-System Logical Drive Discovery Service (Feature A).

Dynamically queries native Windows Win32 APIs (GetLogicalDrives, GetDriveTypeW,
GetDiskFreeSpaceExW, GetVolumeInformationW) to discover all mounted storage drives,
their volume names, filesystem formats, capacity, and real-time usage metrics.

Key Performance & Safety Guarantees:
- Zero recursive directory scanning or file hashing.
- Uses SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOOPENFILEERRORBOX) to prevent modal hangs.
- Each drive is isolated: one unavailable, empty, or optical drive never blocks other drives.
- In-memory TTL caching prevents repeated kernel queries on consecutive UI calls.
- Fast read-only telemetry does not acquire database write locks.
"""

from collections.abc import Generator
from contextlib import contextmanager
import ctypes
from datetime import datetime, timezone
import logging
import os
import sys
import time
from typing import Any

from app.db.session import SessionLocal
from app.models.system_management import DiscoveredDrive

logger = logging.getLogger(__name__)

# Win32 Drive Type constants
DRIVE_UNKNOWN = 0
DRIVE_NO_ROOT_DIR = 1
DRIVE_REMOVABLE = 2
DRIVE_FIXED = 3
DRIVE_REMOTE = 4
DRIVE_CDROM = 5
DRIVE_RAMDISK = 6

DRIVE_TYPE_MAP = {
    DRIVE_UNKNOWN: "UNKNOWN",
    DRIVE_NO_ROOT_DIR: "NO_ROOT_DIR",
    DRIVE_REMOVABLE: "REMOVABLE",
    DRIVE_FIXED: "FIXED",
    DRIVE_REMOTE: "REMOTE",
    DRIVE_CDROM: "CDROM",
    DRIVE_RAMDISK: "RAMDISK",
}

# Windows SetErrorMode flags
SEM_FAILCRITICALERRORS = 0x0001
SEM_NOOPENFILEERRORBOX = 0x8000


@contextmanager
def suppress_win32_critical_errors() -> Generator[None, None, None]:
    """Suppresses Windows critical error dialogs (e.g. empty removable/CD drives)."""
    if sys.platform != "win32":
        yield
        return
    try:
        k32 = ctypes.windll.kernel32
        prev_mode = k32.SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOOPENFILEERRORBOX)
    except Exception:
        prev_mode = None
    try:
        yield
    finally:
        if prev_mode is not None:
            try:
                ctypes.windll.kernel32.SetErrorMode(prev_mode)
            except Exception:
                pass


class DriveDiscoveryService:
    """Manages high-performance dynamic detection and fast telemetry caching of storage drives."""

    def __init__(self) -> None:
        self._is_windows = sys.platform == "win32"
        self._system_drive = os.environ.get("SYSTEMDRIVE", "C:").upper()
        if not self._system_drive.endswith(":"):
            self._system_drive += ":"

        self._cache: list[dict[str, Any]] | None = None
        self._cache_time: float = 0.0
        self.CACHE_TTL_SECONDS = 5.0

    @property
    def system_drive(self) -> str:
        return self._system_drive

    def invalidate_cache(self) -> None:
        """Invalidates the in-memory drive discovery cache."""
        self._cache = None
        self._cache_time = 0.0

    def discover_drives(
        self, persist: bool = False, force_refresh: bool = False
    ) -> list[dict[str, Any]]:
        """Fast dynamic discovery of all mounted drives without recursive file scanning."""
        now = time.time()
        if not force_refresh and self._cache is not None:
            if now - self._cache_time < self.CACHE_TTL_SECONDS:
                return self._cache

        drives: list[dict[str, Any]] = []

        if self._is_windows:
            drives = self._discover_windows_drives()
        else:
            drives = self._discover_fallback_drives()

        self._cache = drives
        self._cache_time = now

        if persist:
            self._persist_drives(drives)

        return drives

    def _discover_windows_drives(self) -> list[dict[str, Any]]:
        """Ultra-fast native Windows drive enumeration via GetLogicalDrives & GetDiskFreeSpaceExW."""
        drives: list[dict[str, Any]] = []
        now_utc = datetime.now(timezone.utc)

        try:
            k32 = ctypes.windll.kernel32

            with suppress_win32_critical_errors():
                bitmask = k32.GetLogicalDrives()
                if not bitmask:
                    logger.warning("GetLogicalDrives returned 0 (no drives detected or call failed)")
                    return self._discover_fallback_drives()

                for i in range(26):
                    if not (bitmask & (1 << i)):
                        continue

                    drive_letter = f"{chr(65 + i)}:"
                    root_path = f"{drive_letter}\\"

                    # Drive type
                    raw_type = k32.GetDriveTypeW(root_path)
                    if raw_type == DRIVE_NO_ROOT_DIR:
                        continue  # No root directory on this letter

                    drive_type = DRIVE_TYPE_MAP.get(raw_type, "UNKNOWN")

                    # Query disk capacity via GetDiskFreeSpaceExW (instant Win32 kernel query)
                    free_caller = ctypes.c_ulonglong(0)
                    total_bytes_c = ctypes.c_ulonglong(0)
                    total_free_c = ctypes.c_ulonglong(0)

                    has_space = k32.GetDiskFreeSpaceExW(
                        root_path,
                        ctypes.byref(free_caller),
                        ctypes.byref(total_bytes_c),
                        ctypes.byref(total_free_c),
                    )

                    total_bytes = total_bytes_c.value if has_space else 0
                    free_bytes = total_free_c.value if has_space else 0
                    available_bytes = free_caller.value if has_space else 0
                    used_bytes = max(0, total_bytes - free_bytes) if has_space else 0
                    used_percent = (
                        round((used_bytes / total_bytes) * 100, 1) if total_bytes > 0 else 0.0
                    )
                    is_accessible = bool(has_space)

                    # Determine status
                    if is_accessible:
                        drive_status = "active"
                    elif raw_type in (DRIVE_REMOVABLE, DRIVE_CDROM):
                        drive_status = "no_media"
                    elif raw_type == DRIVE_REMOTE:
                        drive_status = "disconnected"
                    else:
                        drive_status = "inaccessible"

                    # Query volume name & filesystem format (only if accessible or fixed)
                    volume_name = ""
                    filesystem = "NTFS" if drive_type == "FIXED" else ""

                    if is_accessible:
                        vol_buf = ctypes.create_unicode_buffer(261)
                        fs_buf = ctypes.create_unicode_buffer(261)
                        has_vol = k32.GetVolumeInformationW(
                            root_path,
                            vol_buf,
                            260,
                            None,
                            None,
                            None,
                            fs_buf,
                            260,
                        )
                        if has_vol:
                            volume_name = vol_buf.value
                            filesystem = fs_buf.value or filesystem

                    # Friendly fallback name if empty
                    if not volume_name:
                        if drive_letter.upper() == self._system_drive:
                            volume_name = "OS"
                        elif drive_type == "FIXED":
                            volume_name = f"Local Disk ({drive_letter})"
                        elif drive_type == "REMOVABLE":
                            volume_name = f"Removable Drive ({drive_letter})"
                        elif drive_type == "CDROM":
                            volume_name = f"CD/DVD Drive ({drive_letter})"
                        elif drive_type == "REMOTE":
                            volume_name = f"Network Drive ({drive_letter})"
                        else:
                            volume_name = f"Drive ({drive_letter})"

                    drives.append(
                        {
                            "id": drive_letter,
                            "drive_letter": drive_letter,
                            "volume_name": volume_name,
                            "drive_type": drive_type,
                            "filesystem": filesystem,
                            "total_bytes": total_bytes,
                            "used_bytes": used_bytes,
                            "free_bytes": free_bytes,
                            "available_bytes": available_bytes,
                            "used_percent": used_percent,
                            "is_accessible": is_accessible,
                            "is_system_drive": drive_letter.upper() == self._system_drive,
                            "status": drive_status,
                            "last_scanned_at": None,
                            "last_refreshed_at": now_utc,
                        }
                    )

        except Exception as exc:
            logger.error("Failed to discover Windows drives via Win32 API: %s", exc)
            return self._discover_fallback_drives()

        return drives

    def _discover_fallback_drives(self) -> list[dict[str, Any]]:
        """Fallback for non-Windows or test environments."""
        import shutil

        drives: list[dict[str, Any]] = []
        drive_letter = self._system_drive if self._is_windows else "/"
        root = f"{drive_letter}\\" if self._is_windows else "/"
        now_utc = datetime.now(timezone.utc)

        try:
            usage = shutil.disk_usage(root)
            total = usage.total
            used = usage.used
            free = usage.free
            pct = round((used / total) * 100, 1) if total > 0 else 0.0
            is_acc = True
            st = "active"
        except Exception:
            total, used, free, pct = 0, 0, 0, 0.0
            is_acc = False
            st = "inaccessible"

        drives.append(
            {
                "id": drive_letter,
                "drive_letter": drive_letter,
                "volume_name": "System Volume",
                "drive_type": "FIXED",
                "filesystem": "NTFS" if self._is_windows else "ext4",
                "total_bytes": total,
                "used_bytes": used,
                "free_bytes": free,
                "available_bytes": free,
                "used_percent": pct,
                "is_accessible": is_acc,
                "is_system_drive": True,
                "status": st,
                "last_scanned_at": None,
                "last_refreshed_at": now_utc,
            }
        )
        return drives

    def _persist_drives(self, drives: list[dict[str, Any]]) -> None:
        """Persists discovered drive metadata to SQLite in background or on explicit refresh."""
        db = SessionLocal()
        now_utc = datetime.now(timezone.utc)
        try:
            for item in drives:
                existing = (
                    db.query(DiscoveredDrive)
                    .filter(DiscoveredDrive.drive_letter == item["drive_letter"])
                    .first()
                )
                if existing:
                    existing.volume_name = item["volume_name"]
                    existing.drive_type = item["drive_type"]
                    existing.filesystem = item["filesystem"]
                    existing.total_bytes = item["total_bytes"]
                    existing.used_bytes = item["used_bytes"]
                    existing.free_bytes = item["free_bytes"]
                    existing.is_accessible = item["is_accessible"]
                    existing.is_system_drive = item["is_system_drive"]
                else:
                    new_drive = DiscoveredDrive(
                        id=item["id"],
                        drive_letter=item["drive_letter"],
                        volume_name=item["volume_name"],
                        drive_type=item["drive_type"],
                        filesystem=item["filesystem"],
                        total_bytes=item["total_bytes"],
                        used_bytes=item["used_bytes"],
                        free_bytes=item["free_bytes"],
                        is_accessible=item["is_accessible"],
                        is_system_drive=item["is_system_drive"],
                        discovered_at=now_utc,
                    )
                    db.add(new_drive)
            db.commit()
        except Exception as e:
            db.rollback()
            logger.error("Failed to persist discovered drives: %s", e)
        finally:
            db.close()


drive_service = DriveDiscoveryService()
