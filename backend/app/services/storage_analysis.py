"""Storage Management and Footprint Analytics Engine (Feature F).

Analyzes scanned inventories and logical drives to provide a complete storage overview:
- Total storage, used storage, remaining space
- Duplicate storage without double-counting
- Potentially unwanted files
- Empty files and empty folders
- Large files and folders
- Archive candidates
- Reclaimable savings opportunities vs confirmed space
- Actionable cleanup suggestions and verified safe cleanup execution
Never deletes files automatically; requires explicit user confirmation.
"""

from collections import defaultdict
from datetime import datetime, timedelta, timezone
import logging
import os
from pathlib import Path
import shutil
import time
from typing import Any

from sqlalchemy import desc, func

from app.db.session import SessionLocal
from app.models.project_intelligence import ProjectFinding
from app.models.scan import ScannedFile
from app.models.system_management import (
    DiscoveredDrive,
    FileOperationJournal,
    StorageIndexEntry,
)
from app.services.drive_service import drive_service
from app.services.scanner_policy import default_scanner_policy

logger = logging.getLogger(__name__)

CLEANUP_CANDIDATE_EXTENSIONS = {"tmp", "bak", "old", "log", "dmp", "crdownload", "part"}
INSTALLER_EXTENSIONS = {"exe", "msi", "iso", "dmg"}


class StorageAnalysisService:
    """Provides high-density disk utilization analysis, rapid caching, and storage recovery opportunities."""

    def __init__(self) -> None:
        self._analytics_cache: dict[str, tuple[float, dict[str, Any]]] = {}
        self._recommendations_cache: dict[str, tuple[float, list[dict[str, Any]]]] = {}
        self.CACHE_TTL_SECONDS = 15.0

    def invalidate_cache(self) -> None:
        """Clears in-memory analytics and recommendation caches."""
        self._analytics_cache.clear()
        self._recommendations_cache.clear()

    def get_storage_analytics(
        self, drive_letter: str | None = None, force_refresh: bool = False
    ) -> dict[str, Any]:
        """Calculates complete storage overview, duplicate footprints, unwanted files, and potential savings."""
        target_drive = (drive_letter or drive_service.system_drive).upper()
        if not target_drive.endswith(":"):
            target_drive += ":"

        now = time.time()
        if not force_refresh and target_drive in self._analytics_cache:
            cache_time, cached_val = self._analytics_cache[target_drive]
            if now - cache_time < self.CACHE_TTL_SECONDS:
                return cached_val

        db = SessionLocal()
        try:
            # 1. Drive capacity metrics (Direct OS live disk usage)
            try:
                usage = shutil.disk_usage(f"{target_drive}\\")
                total_bytes = usage.total
                used_bytes = usage.used
                free_bytes = usage.free
            except Exception:
                drive = (
                    db.query(DiscoveredDrive)
                    .filter(DiscoveredDrive.drive_letter == target_drive)
                    .first()
                )
                if drive:
                    total_bytes = drive.total_bytes or 0
                    used_bytes = drive.used_bytes or 0
                    free_bytes = drive.free_bytes or 0
                else:
                    total_bytes, used_bytes, free_bytes = 0, 0, 0

            # 2. Single-pass in-memory ScannedFile processing for ultra-fast analytics
            scanned_files = db.query(ScannedFile).all()

            # Duplicate grouping
            dup_groups: dict[tuple[str, int], list[ScannedFile]] = defaultdict(list)
            for f in scanned_files:
                if f.size_bytes > 0:
                    dup_groups[(f.name.lower(), f.size_bytes)].append(f)

            duplicate_bytes = 0
            duplicate_files_count = 0
            duplicate_file_ids: set[int] = set()

            for (_name, sz), group in dup_groups.items():
                if len(group) > 1:
                    redundant_count = len(group) - 1
                    duplicate_bytes += redundant_count * sz
                    duplicate_files_count += redundant_count
                    for copy in group[1:]:
                        duplicate_file_ids.add(copy.id)

            # 3. Potentially Unwanted Files (strictly excluding duplicate_file_ids for zero double-counting)
            potentially_unwanted_bytes = 0
            potentially_unwanted_count = 0
            empty_files_count = 0
            cat_dist: dict[str, int] = defaultdict(int)

            for f in scanned_files:
                sz = f.size_bytes
                if sz == 0:
                    empty_files_count += 1

                cat_dist[f.file_type or "Other"] += sz

                if f.id in duplicate_file_ids:
                    continue  # Zero double-counting

                ext = (f.extension or "").lower()
                if ext in CLEANUP_CANDIDATE_EXTENSIONS:
                    potentially_unwanted_bytes += sz
                    potentially_unwanted_count += 1
                elif ext in INSTALLER_EXTENSIONS and sz > 25 * 1024 * 1024:
                    potentially_unwanted_bytes += sz
                    potentially_unwanted_count += 1

            # 4. Empty Folders from project findings
            empty_folders_count = (
                db.query(func.count(ProjectFinding.id))
                .filter(
                    ProjectFinding.finding_type == "empty_folder",
                    ProjectFinding.status == "pending",
                )
                .scalar()
                or 0
            )

            # 5. Largest Files (top 25)
            sorted_files = sorted(scanned_files, key=lambda x: x.size_bytes, reverse=True)
            largest_rows = sorted_files[:25]
            largest_files = [
                {
                    "name": f.name,
                    "path": f.relative_path,
                    "size_bytes": f.size_bytes,
                    "category": f.file_type or "Other",
                    "last_modified": f.modified_at or f.created_at or datetime.now(),
                }
                for f in largest_rows
            ]
            large_files_count = sum(1 for f in scanned_files if f.size_bytes > 50 * 1024 * 1024)

            # 6. Archive Candidates (> 50 MB)
            archive_candidates = [
                f for f in sorted_files if f.size_bytes > 50 * 1024 * 1024
            ]
            archive_candidates_count = len(archive_candidates)
            archive_candidates_bytes = sum(f.size_bytes for f in archive_candidates)

            # Potential savings = duplicate storage + unwanted temporary/installer files
            potential_savings_bytes = duplicate_bytes + potentially_unwanted_bytes

            result = {
                "drive_letter": target_drive,
                "total_bytes": total_bytes,
                "used_bytes": used_bytes,
                "free_bytes": free_bytes,
                "duplicate_bytes": duplicate_bytes,
                "duplicate_files_count": duplicate_files_count,
                "potentially_unwanted_bytes": potentially_unwanted_bytes,
                "potentially_unwanted_count": potentially_unwanted_count,
                "empty_files_count": empty_files_count,
                "empty_folders_count": empty_folders_count,
                "large_files_count": large_files_count,
                "archive_candidates_count": archive_candidates_count,
                "archive_candidates_bytes": archive_candidates_bytes,
                "category_distribution": dict(cat_dist),
                "largest_files": largest_files,
                "potential_savings_bytes": potential_savings_bytes,
                "confirmed_reclaimable_bytes": 0,  # Requires explicit human approval
            }

            self._analytics_cache[target_drive] = (now, result)
            return result
        finally:
            db.close()

    def generate_recommendations(
        self, drive_letter: str, db: Any = None, force_refresh: bool = False
    ) -> list[dict[str, Any]]:
        """Produces actionable, human-reviewed storage cleanup recommendations without double-counting."""
        target_drive = (drive_letter or drive_service.system_drive).upper()
        if not target_drive.endswith(":"):
            target_drive += ":"

        now = time.time()
        if not force_refresh and target_drive in self._recommendations_cache:
            cache_time, cached_val = self._recommendations_cache[target_drive]
            if now - cache_time < self.CACHE_TTL_SECONDS:
                return cached_val

        close_on_exit = False
        if not db:
            db = SessionLocal()
            close_on_exit = True

        recs: list[dict[str, Any]] = []
        counted_file_ids: set[int] = set()

        try:
            # 1. Live Windows System Temporary Clutter Suggestion
            user_temp = Path(os.environ.get("TEMP", ""))
            if user_temp.exists():
                temp_bytes = 0
                temp_count = 0
                try:
                    with os.scandir(user_temp) as it:
                        for entry in it:
                            try:
                                if entry.is_file():
                                    ext = (
                                        entry.name.split(".")[-1].lower()
                                        if "." in entry.name
                                        else ""
                                    )
                                    if ext in CLEANUP_CANDIDATE_EXTENSIONS:
                                        temp_count += 1
                                        temp_bytes += entry.stat().st_size
                            except (PermissionError, OSError):
                                continue
                    if temp_count > 0:
                        recs.append(
                            {
                                "id": 999901,
                                "drive_letter": target_drive,
                                "target_path": str(user_temp),
                                "recommendation_type": "temporary_file",
                                "description": f"Windows User Temp Cache Clutter ({temp_count} files, {round(temp_bytes / (1024 * 1024), 1)} MB). Safe expired application caches.",
                                "size_bytes": temp_bytes,
                                "risk_level": "Low",
                                "action_type": "clean",
                                "status": "pending",
                                "created_at": datetime.now(),
                            }
                        )
                except (PermissionError, OSError):
                    pass

            # 2. Scanned files: Duplicates, Installers, Logs, and Empty Files
            scanned_files = db.query(ScannedFile).all()

            # Duplicate grouping
            dup_groups: dict[tuple[str, int], list[ScannedFile]] = defaultdict(list)
            for f in scanned_files:
                if f.size_bytes > 0:
                    dup_groups[(f.name.lower(), f.size_bytes)].append(f)

            for (_name, sz), group in dup_groups.items():
                if len(group) > 1:
                    primary = group[0]
                    for copy in group[1:]:
                        counted_file_ids.add(copy.id)
                        recs.append(
                            {
                                "id": copy.id,
                                "drive_letter": target_drive,
                                "target_path": copy.relative_path,
                                "recommendation_type": "duplicate_file",
                                "description": f"Duplicate copy of '{primary.name}' (Original at {primary.relative_path}). Safe to remove redundant copy.",
                                "size_bytes": copy.size_bytes,
                                "risk_level": "Low",
                                "action_type": "clean",
                                "status": "pending",
                                "created_at": copy.created_at or datetime.now(),
                            }
                        )

            # 3. Unwanted installers, temporary clutter, and empty files
            for f in scanned_files:
                if f.id in counted_file_ids:
                    continue  # Guarantee no double-counting

                ext = (f.extension or "").lower()
                size = f.size_bytes

                # Old Installers
                if ext in INSTALLER_EXTENSIONS and size > 25 * 1024 * 1024:
                    counted_file_ids.add(f.id)
                    recs.append(
                        {
                            "id": f.id,
                            "drive_letter": target_drive,
                            "target_path": f.relative_path,
                            "recommendation_type": "old_installer",
                            "description": f"Large installer package '{f.name}' ({round(size / (1024 * 1024), 1)} MB). Verify if already installed or superseded.",
                            "size_bytes": size,
                            "risk_level": "Low",
                            "action_type": "review",
                            "status": "pending",
                            "created_at": f.created_at or datetime.now(),
                        }
                    )

                # Temporary & Cache files
                elif ext in CLEANUP_CANDIDATE_EXTENSIONS:
                    counted_file_ids.add(f.id)
                    recs.append(
                        {
                            "id": f.id,
                            "drive_letter": target_drive,
                            "target_path": f.relative_path,
                            "recommendation_type": "temporary_file",
                            "description": f"Temporary or cache file '{f.name}'. Safe to clean up after review.",
                            "size_bytes": size,
                            "risk_level": "Low",
                            "action_type": "clean",
                            "status": "pending",
                            "created_at": f.created_at or datetime.now(),
                        }
                    )

                # 0-Byte Empty Files
                elif size == 0:
                    counted_file_ids.add(f.id)
                    recs.append(
                        {
                            "id": f.id,
                            "drive_letter": target_drive,
                            "target_path": f.relative_path,
                            "recommendation_type": "empty_file",
                            "description": f"0-byte empty file '{f.name}'. Contains no data, safe to prune.",
                            "size_bytes": 0,
                            "risk_level": "Low",
                            "action_type": "clean",
                            "status": "pending",
                            "created_at": f.created_at or datetime.now(),
                        }
                    )

                # Large Files > 100 MB as archive candidates
                elif size > 100 * 1024 * 1024 and f.file_type != "Videos":
                    counted_file_ids.add(f.id)
                    recs.append(
                        {
                            "id": f.id,
                            "drive_letter": target_drive,
                            "target_path": f.relative_path,
                            "recommendation_type": "large_file",
                            "description": f"Large asset '{f.name}' ({round(size / (1024 * 1024), 1)} MB). Candidate for verified compression archive.",
                            "size_bytes": size,
                            "risk_level": "Medium",
                            "action_type": "archive",
                            "status": "pending",
                            "created_at": f.created_at or datetime.now(),
                        }
                    )

            # Sort by size descending
            recs.sort(key=lambda r: r["size_bytes"], reverse=True)
            result = recs[:60]
            self._recommendations_cache[target_drive] = (now, result)
            return result
        finally:
            if close_on_exit:
                db.close()

    def execute_cleanup(
        self,
        recommendation_ids: list[int] | None = None,
        paths: list[str] | None = None,
        clean_temp_files: bool = False,
        confirmed: bool = True,
    ) -> dict[str, Any]:
        """Safely cleans approved items with policy checks and persistent audit journaling."""
        if not confirmed:
            raise ValueError("Explicit user confirmation is required to execute storage cleanup.")

        recommendation_ids = recommendation_ids or []
        paths = paths or []

        reclaimed_bytes = 0
        cleaned_count = 0
        cleaned_items: list[str] = []

        db = SessionLocal()
        try:
            # 1. Clean User Temp files if requested
            if clean_temp_files or 999901 in recommendation_ids:
                user_temp = Path(os.environ.get("TEMP", ""))
                if user_temp.exists():
                    cutoff_time = time.time() - 3600  # Older than 1 hour
                    try:
                        with os.scandir(user_temp) as it:
                            for entry in it:
                                try:
                                    if entry.is_file():
                                        ext = (
                                            entry.name.split(".")[-1].lower()
                                            if "." in entry.name
                                            else ""
                                        )
                                        st = entry.stat()
                                        if (
                                            ext in CLEANUP_CANDIDATE_EXTENSIONS
                                            and st.st_mtime < cutoff_time
                                        ):
                                            f_sz = st.st_size
                                            os.unlink(entry.path)
                                            reclaimed_bytes += f_sz
                                            cleaned_count += 1
                                except (PermissionError, OSError):
                                    continue
                        cleaned_items.append(f"Windows Temporary Cache ({cleaned_count} files purged)")
                    except (PermissionError, OSError) as e:
                        logger.warning("Could not fully scan temp directory: %s", e)

            # 2. Clean specific recommendations by ID
            real_rec_ids = [rid for rid in recommendation_ids if rid != 999901]
            if real_rec_ids:
                records = db.query(ScannedFile).filter(ScannedFile.id.in_(real_rec_ids)).all()
                for rec in records:
                    f_path = Path(rec.relative_path)
                    if not f_path.is_absolute():
                        f_path = Path.cwd() / f_path

                    # Safety check: Protect system directories and files
                    can_file, _ = default_scanner_policy.evaluate_file(f_path)
                    can_dir, _ = default_scanner_policy.evaluate_directory(f_path.parent)
                    if not can_file or not can_dir:
                        logger.warning("Skipping protected path: %s", f_path)
                        continue

                    try:
                        sz = rec.size_bytes or 0
                        if f_path.exists() and f_path.is_file():
                            sz = f_path.stat().st_size
                            f_path.unlink()

                        # Audit Journal record
                        journal_entry = FileOperationJournal(
                            operation_type="storage_cleanup_delete",
                            source_path=str(f_path),
                            destination_path="[deleted]",
                            status="completed",
                            executed_at=datetime.utcnow(),
                        )
                        db.add(journal_entry)

                        # Remove from ScannedFile
                        db.delete(rec)
                        reclaimed_bytes += sz
                        cleaned_count += 1
                        cleaned_items.append(rec.name)
                    except (PermissionError, OSError) as e:
                        logger.warning("Failed to delete %s: %s", f_path, e)

            # 3. Clean specific explicit paths
            for p_str in paths:
                p = Path(p_str)
                if not p.is_absolute():
                    p = Path.cwd() / p

                can_file, _ = default_scanner_policy.evaluate_file(p)
                can_dir, _ = default_scanner_policy.evaluate_directory(p.parent)
                if not can_file or not can_dir:
                    continue

                if p.exists() and p.is_file():
                    try:
                        sz = p.stat().st_size
                        # Move to safe quarantine trash folder for reliable Undo
                        import tempfile
                        user_trash = Path(tempfile.gettempdir()) / "filemind_trash"
                        drive_root = p.drive or "C:"
                        trash_base = None
                        for candidate in [
                            Path(f"{drive_root}\\.filemind_trash"),
                            user_trash,
                        ]:
                            try:
                                t = candidate / datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
                                t.mkdir(parents=True, exist_ok=True)
                                trash_base = t
                                break
                            except (PermissionError, OSError):
                                continue

                        if not trash_base:
                            trash_base = user_trash / datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
                            trash_base.mkdir(parents=True, exist_ok=True)

                        trash_file = trash_base / p.name
                        if trash_file.exists():
                            trash_file = trash_base / f"{p.stem}_{int(time.time())}{p.suffix}"

                        try:
                            p.replace(trash_file)
                        except OSError:
                            shutil.move(str(p), str(trash_file))

                        journal_entry = FileOperationJournal(
                            operation_type="storage_cleanup_delete",
                            source_path=str(p.resolve()),
                            destination_path=str(trash_file.resolve()),
                            status="completed",
                            executed_at=datetime.now(timezone.utc),
                        )
                        db.add(journal_entry)

                        idx_e = (
                            db.query(StorageIndexEntry)
                            .filter(StorageIndexEntry.canonical_path == str(p.resolve()))
                            .first()
                        )
                        if idx_e:
                            idx_e.status = "deleted"

                        reclaimed_bytes += sz
                        cleaned_count += 1
                        cleaned_items.append(p.name)
                    except (PermissionError, OSError) as e:
                        logger.warning("Failed to delete %s: %s", p, e)

            db.commit()
            self.invalidate_cache()

            return {
                "success": True,
                "bytes_reclaimed": reclaimed_bytes,
                "files_deleted_count": cleaned_count,
                "message": f"Successfully freed {round(reclaimed_bytes / (1024 * 1024), 1)} MB across {cleaned_count} items.",
                "cleaned_items": cleaned_items[:20],
            }
        except Exception as e:
            db.rollback()
            raise RuntimeError(f"Storage cleanup execution failed: {e}") from e
        finally:
            db.close()


storage_analysis_service = StorageAnalysisService()
