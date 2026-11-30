"""Incremental Storage Intelligence & Continuous Filesystem Monitoring Engine.

Provides:
- Layer A: Persistent baseline analysis per drive/scope with incremental caching.
- Layer B: Continuous Windows filesystem change monitoring (ReadDirectoryChangesW via watchfiles).
- Layer C: Periodic metadata-only reconciliation for missed events and crash recovery.
- Category-specific incremental analysis: Large files, Empty items, Duplicates, Temp clutter, Archive candidates.
- Zero double-counting guarantee for potential storage savings.
- Memory-safe for 8 GB RAM laptops (streaming 64KB hashing, bounded batches, thread pooling).
"""

from collections import defaultdict
import contextlib
from datetime import datetime, UTC
import hashlib
import logging
import os
from pathlib import Path
import queue
import shutil
import threading
import time
from typing import Any, Callable

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session
from watchfiles import Change, watch

from app.core.classification import classify_extension
from app.db.session import SessionLocal
from app.models.project_intelligence import ProjectFinding
from app.models.scan import ScannedFile
from app.models.system_management import (
    DiscoveredDrive,
    FileOperationJournal,
    StorageChangeEvent,
    StorageIndexEntry,
    StorageMonitorScope,
    StorageRecommendation,
)
from app.services.drive_service import drive_service
from app.services.scanner_policy import default_scanner_policy

logger = logging.getLogger(__name__)

# Constants
LARGE_FILE_THRESHOLD_BYTES = 50 * 1024 * 1024  # 50 MB
LARGE_INSTALLER_THRESHOLD_BYTES = 25 * 1024 * 1024  # 25 MB
CLEANUP_CANDIDATE_EXTENSIONS = {"tmp", "bak", "old", "log", "dmp", "crdownload", "part"}
INSTALLER_EXTENSIONS = {"exe", "msi", "iso", "dmg"}
HASH_CHUNK_SIZE = 64 * 1024  # 64 KB streaming chunks (low RAM consumption)
BATCH_COMMIT_SIZE = 250


PROJECT_SIGNATURES = {".git", "package.json", "pyproject.toml", "Cargo.toml", "requirements.txt", "pom.xml", "go.mod"}


def is_inside_project(path: Path, max_depth: int = 5) -> bool:
    """Detects whether a file resides within a software project directory."""
    try:
        curr = path.parent
        for _ in range(max_depth):
            if any((curr / sig).exists() for sig in PROJECT_SIGNATURES):
                return True
            if curr.parent == curr:
                break
            curr = curr.parent
    except Exception:
        pass
    return False


def compute_sha256(file_path: Path, max_bytes: int | None = None) -> str:
    """Calculates streaming SHA-256 hash without loading full file into memory."""
    hasher = hashlib.sha256()
    bytes_read = 0
    try:
        with open(file_path, "rb") as f:
            while chunk := f.read(HASH_CHUNK_SIZE):
                hasher.update(chunk)
                bytes_read += len(chunk)
                if max_bytes and bytes_read >= max_bytes:
                    break
        return hasher.hexdigest()
    except (OSError, PermissionError):
        return ""


class IncrementalStorageService:
    """Service managing persistent storage indexes, incremental analysis, and reconciliation."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cache_analytics: dict[str, tuple[float, dict[str, Any]]] = {}
        self.CACHE_TTL_SECONDS = 5.0

    def get_or_create_scope(
        self, drive_letter: str, target_path: str | None = None, db: Session | None = None
    ) -> StorageMonitorScope:
        """Retrieves or registers a monitored scope in the database."""
        target_drive = drive_letter.upper()
        if not target_drive.endswith(":"):
            target_drive += ":"
        target_root = target_path or f"{target_drive}\\"

        close_db = False
        if db is None:
            db = SessionLocal()
            close_db = True

        try:
            scope = (
                db.query(StorageMonitorScope)
                .filter(StorageMonitorScope.target_path == target_root)
                .first()
            )
            if not scope:
                scope = StorageMonitorScope(
                    drive_letter=target_drive,
                    target_path=target_root,
                    scope_type="drive" if target_path is None or target_path == f"{target_drive}\\" else "directory",
                    baseline_status="not_started",
                    monitoring_status="active",
                    created_at=datetime.now(UTC),
                    updated_at=datetime.now(UTC),
                )
                db.add(scope)
                db.commit()
                db.refresh(scope)
            return scope
        finally:
            if close_db:
                db.close()

    def build_baseline(
        self,
        scope_id: int,
        progress_callback: Callable[[int, int], None] | None = None,
        cancel_event: threading.Event | None = None,
    ) -> dict[str, Any]:
        """Establishes an initial persistent baseline for the scope.

        Scans files, categorizes items, calculates hashes only when sizes match,
        and saves indexed records into SQLite. Reusable across application restarts.
        """
        db = SessionLocal()
        try:
            scope = db.query(StorageMonitorScope).filter(StorageMonitorScope.id == scope_id).first()
            if not scope:
                raise ValueError(f"Monitor scope {scope_id} not found.")

            scope.baseline_status = "running"
            scope.error_message = None
            db.commit()

            root_path = Path(scope.target_path)
            if not root_path.exists():
                scope.baseline_status = "failed"
                scope.error_message = f"Path {scope.target_path} does not exist."
                db.commit()
                return {"success": False, "error": scope.error_message}

            # Clear previous index entries for this scope to ensure clean baseline
            if scope.scope_type == "directory":
                db.query(StorageIndexEntry).filter(
                    StorageIndexEntry.canonical_path.like(f"{str(root_path)}%")
                ).delete()
            else:
                db.query(StorageIndexEntry).filter(
                    StorageIndexEntry.drive_letter == scope.drive_letter
                ).delete()
            db.commit()

            total_files = 0
            total_bytes = 0
            size_candidates: dict[int, list[StorageIndexEntry]] = defaultdict(list)
            batch: list[StorageIndexEntry] = []

            # 1. Traversal and metadata collection
            for root, dirs, files in os.walk(str(root_path)):
                if cancel_event and cancel_event.is_set():
                    scope.baseline_status = "not_started"
                    db.commit()
                    return {"success": False, "cancelled": True}

                current_dir = Path(root)
                # Check policy directory evaluation
                can_traverse, _ = default_scanner_policy.evaluate_directory(current_dir)
                if not can_traverse:
                    dirs.clear()  # Do not traverse forbidden system trees
                    continue

                # Empty folder detection
                if not dirs and not files:
                    empty_entry = StorageIndexEntry(
                        canonical_path=str(current_dir.resolve()),
                        drive_letter=scope.drive_letter,
                        name=current_dir.name or str(current_dir),
                        extension="",
                        file_type="Directory",
                        size_bytes=0,
                        created_time=datetime.now(UTC),
                        modified_time=datetime.now(UTC),
                        is_directory=True,
                        is_empty=True,
                        is_large=False,
                        is_unwanted=False,
                        is_archive_candidate=False,
                        is_project_file=False,
                        is_protected=False,
                        status="active",
                        last_analyzed_at=datetime.now(UTC),
                        created_at=datetime.now(UTC),
                        updated_at=datetime.now(UTC),
                    )
                    batch.append(empty_entry)

                for filename in files:
                    if cancel_event and cancel_event.is_set():
                        scope.baseline_status = "not_started"
                        db.commit()
                        return {"success": False, "cancelled": True}

                    file_path = current_dir / filename
                    can_index, _ = default_scanner_policy.evaluate_file(file_path)
                    if not can_index:
                        continue

                    try:
                        stat_res = file_path.stat()
                        size = stat_res.st_size
                        mtime = datetime.fromtimestamp(stat_res.st_mtime, tz=UTC)
                        ctime = datetime.fromtimestamp(stat_res.st_ctime, tz=UTC)
                    except (OSError, PermissionError):
                        continue

                    ext = file_path.suffix.lstrip(".").lower()
                    file_cat = classify_extension(ext)

                    is_empty = size == 0
                    is_large = size > LARGE_FILE_THRESHOLD_BYTES
                    is_unwanted = (
                        ext in CLEANUP_CANDIDATE_EXTENSIONS
                        or (ext in INSTALLER_EXTENSIONS and size > LARGE_INSTALLER_THRESHOLD_BYTES)
                    )
                    is_archive = is_large and not is_unwanted

                    entry = StorageIndexEntry(
                        canonical_path=str(file_path.resolve()),
                        drive_letter=scope.drive_letter,
                        name=filename,
                        extension=ext,
                        file_type=file_cat,
                        size_bytes=size,
                        created_time=ctime,
                        modified_time=mtime,
                        is_directory=False,
                        is_empty=is_empty,
                        is_large=is_large,
                        is_unwanted=is_unwanted,
                        is_archive_candidate=is_archive,
                        is_project_file=is_inside_project(file_path),
                        is_protected=False,
                        content_hash=None,
                        duplicate_group=None,
                        status="active",
                        last_analyzed_at=datetime.now(UTC),
                        created_at=datetime.now(UTC),
                        updated_at=datetime.now(UTC),
                    )

                    batch.append(entry)
                    if size > 0:
                        size_candidates[size].append(entry)

                    total_files += 1
                    total_bytes += size

                    if len(batch) >= BATCH_COMMIT_SIZE:
                        db.bulk_save_objects(batch)
                        db.commit()
                        batch.clear()
                        if progress_callback:
                            progress_callback(total_files, total_bytes)

            if batch:
                db.bulk_save_objects(batch)
                db.commit()
                batch.clear()

            # 2. Duplicate Detection: Hash only files that share the exact same size
            duplicates_found = 0
            for sz, candidates in size_candidates.items():
                if len(candidates) > 1:
                    hash_groups: dict[str, list[StorageIndexEntry]] = defaultdict(list)
                    for item in candidates:
                        h = compute_sha256(Path(item.canonical_path))
                        if h:
                            item.content_hash = h
                            hash_groups[h].append(item)

                    for h, group in hash_groups.items():
                        if len(group) > 1:
                            dup_group_id = h[:16]
                            for item in group:
                                item.duplicate_group = dup_group_id
                            duplicates_found += len(group) - 1

            # Commit hashed duplicates
            db.commit()

            # 3. Finalize Scope Status
            scope.baseline_status = "completed"
            scope.monitoring_status = "active"
            scope.total_files_indexed = total_files
            scope.total_bytes_indexed = total_bytes
            scope.new_duplicates_count = 0
            scope.new_empty_count = 0
            scope.new_large_count = 0
            scope.last_baseline_at = datetime.now(UTC)
            scope.last_reconciled_at = datetime.now(UTC)
            db.commit()

            self._cache_analytics.pop(scope.drive_letter, None)
            return {
                "success": True,
                "total_files": total_files,
                "total_bytes": total_bytes,
                "duplicates_found": duplicates_found,
            }
        except Exception as e:
            logger.error("Failed to build baseline for scope %s: %s", scope_id, e, exc_info=True)
            db.rollback()
            scope = db.query(StorageMonitorScope).filter(StorageMonitorScope.id == scope_id).first()
            if scope:
                scope.baseline_status = "failed"
                scope.error_message = str(e)
                db.commit()
            return {"success": False, "error": str(e)}
        finally:
            db.close()

    def process_change_event(
        self, event_type: str, raw_path: str, old_path: str | None = None, db: Session | None = None
    ) -> dict[str, Any]:
        """Applies an incremental filesystem change without rescanning the drive."""
        close_db = False
        if db is None:
            db = SessionLocal()
            close_db = True

        try:
            p = Path(raw_path)
            try:
                canonical = str(p.resolve())
            except Exception:
                canonical = str(p)

            drive_letter = (p.drive or "C:").upper()
            if not drive_letter.endswith(":"):
                drive_letter += ":"

            scope = (
                db.query(StorageMonitorScope)
                .filter(StorageMonitorScope.drive_letter == drive_letter)
                .first()
            )
            scope_id = scope.id if scope else None

            # Record event in journal/queue
            chg_event = StorageChangeEvent(
                scope_id=scope_id,
                event_type=event_type,
                path=canonical,
                old_path=old_path,
                status="processed",
                occurred_at=datetime.now(UTC),
                processed_at=datetime.now(UTC),
            )
            db.add(chg_event)

            # Invalidate analytics cache
            self._cache_analytics.pop(drive_letter, None)

            # 1. DELETED EVENT
            if event_type in ("deleted", "dir_deleted"):
                entry = (
                    db.query(StorageIndexEntry)
                    .filter(StorageIndexEntry.canonical_path == canonical)
                    .first()
                )
                if entry:
                    dup_group = entry.duplicate_group
                    entry.status = "deleted"
                    # If this file belonged to a duplicate group, check if only 1 remains
                    if dup_group:
                        remaining = (
                            db.query(StorageIndexEntry)
                            .filter(
                                StorageIndexEntry.duplicate_group == dup_group,
                                StorageIndexEntry.status == "active",
                                StorageIndexEntry.id != entry.id,
                            )
                            .all()
                        )
                        if len(remaining) == 1:
                            # Disband duplicate group (only 1 copy remains)
                            remaining[0].duplicate_group = None

                    db.commit()
                    return {"success": True, "action": "deleted", "path": canonical}
                return {"success": True, "action": "ignored_not_indexed", "path": canonical}

            # 2. RENAMED EVENT
            if event_type in ("renamed", "dir_renamed") and old_path:
                try:
                    old_canonical = str(Path(old_path).resolve())
                except Exception:
                    old_canonical = old_path

                entry = (
                    db.query(StorageIndexEntry)
                    .filter(StorageIndexEntry.canonical_path == old_canonical)
                    .first()
                )
                if entry:
                    entry.canonical_path = canonical
                    entry.name = p.name
                    entry.extension = p.suffix.lstrip(".").lower()
                    entry.file_type = classify_extension(entry.extension)
                    entry.updated_at = datetime.now(UTC)
                    db.commit()
                    return {"success": True, "action": "renamed", "path": canonical}

            # 3. CREATED / MODIFIED EVENT
            if not p.exists():
                return {"success": False, "action": "file_not_found", "path": canonical}

            # Check scanner safety policy
            if p.is_dir():
                can_traverse, _ = default_scanner_policy.evaluate_directory(p)
                if not can_traverse:
                    return {"success": False, "action": "policy_forbidden", "path": canonical}
                is_dir = True
                size = 0
                mtime = datetime.now(UTC)
                ctime = datetime.now(UTC)
            else:
                can_index, _ = default_scanner_policy.evaluate_file(p)
                if not can_index:
                    return {"success": False, "action": "policy_forbidden", "path": canonical}
                is_dir = False
                try:
                    st = p.stat()
                    size = st.st_size
                    mtime = datetime.fromtimestamp(st.st_mtime, tz=UTC)
                    ctime = datetime.fromtimestamp(st.st_ctime, tz=UTC)
                except (OSError, PermissionError):
                    return {"success": False, "action": "access_denied", "path": canonical}

            ext = p.suffix.lstrip(".").lower()
            file_cat = "Directory" if is_dir else classify_extension(ext)
            is_empty = (size == 0) if not is_dir else not any(p.iterdir())
            is_large = size > LARGE_FILE_THRESHOLD_BYTES
            is_unwanted = (
                ext in CLEANUP_CANDIDATE_EXTENSIONS
                or (ext in INSTALLER_EXTENSIONS and size > LARGE_INSTALLER_THRESHOLD_BYTES)
            )
            is_archive = is_large and not is_unwanted

            entry = (
                db.query(StorageIndexEntry)
                .filter(StorageIndexEntry.canonical_path == canonical)
                .first()
            )

            # Check duplicate candidacy: only hash if another active file shares this exact size
            content_hash = None
            dup_group_id = None
            if not is_dir and size > 0:
                same_size_candidates = (
                    db.query(StorageIndexEntry)
                    .filter(
                        StorageIndexEntry.drive_letter == drive_letter,
                        StorageIndexEntry.size_bytes == size,
                        StorageIndexEntry.status == "active",
                        StorageIndexEntry.canonical_path != canonical,
                    )
                    .all()
                )
                if same_size_candidates:
                    content_hash = compute_sha256(p)
                    if content_hash:
                        for cand in same_size_candidates:
                            if not cand.content_hash:
                                cand.content_hash = compute_sha256(Path(cand.canonical_path))
                            if cand.content_hash == content_hash:
                                dup_group_id = content_hash[:16]
                                cand.duplicate_group = dup_group_id

            if entry:
                # Update existing record
                entry.name = p.name
                entry.extension = ext
                entry.file_type = file_cat
                entry.size_bytes = size
                entry.modified_time = mtime
                entry.is_empty = is_empty
                entry.is_large = is_large
                entry.is_unwanted = is_unwanted
                entry.is_archive_candidate = is_archive
                entry.status = "active"
                entry.content_hash = content_hash or entry.content_hash
                entry.duplicate_group = dup_group_id or entry.duplicate_group
                entry.last_analyzed_at = datetime.now(UTC)
                entry.updated_at = datetime.now(UTC)
            else:
                # Insert new record
                entry = StorageIndexEntry(
                    canonical_path=canonical,
                    drive_letter=drive_letter,
                    name=p.name,
                    extension=ext,
                    file_type=file_cat,
                    size_bytes=size,
                    created_time=ctime,
                    modified_time=mtime,
                    is_directory=is_dir,
                    is_empty=is_empty,
                    is_large=is_large,
                    is_unwanted=is_unwanted,
                    is_archive_candidate=is_archive,
                    is_project_file=is_inside_project(p),
                    is_protected=False,
                    content_hash=content_hash,
                    duplicate_group=dup_group_id,
                    status="active",
                    last_analyzed_at=datetime.now(UTC),
                    created_at=datetime.now(UTC),
                    updated_at=datetime.now(UTC),
                )
                db.add(entry)

                # Increment new item indicators on scope
                if scope:
                    if dup_group_id:
                        scope.new_duplicates_count += 1
                    if is_empty:
                        scope.new_empty_count += 1
                    if is_large:
                        scope.new_large_count += 1
                    scope.last_event_at = datetime.now(UTC)

            db.commit()
            return {"success": True, "action": event_type, "path": canonical}
        except Exception as e:
            logger.error("Error processing change event %s on %s: %s", event_type, raw_path, e)
            if db:
                db.rollback()
            return {"success": False, "error": str(e)}
        finally:
            if close_db and db:
                db.close()

    def reconcile_scope(self, scope_id: int) -> dict[str, Any]:
        """Performs fast metadata reconciliation (verifies existence, size, and mtime).

        Does not rehash all files unless size or timestamp changed.
        """
        db = SessionLocal()
        try:
            scope = db.query(StorageMonitorScope).filter(StorageMonitorScope.id == scope_id).first()
            if not scope:
                raise ValueError(f"Scope {scope_id} not found.")

            scope.monitoring_status = "reconciling"
            db.commit()

            root_path = Path(scope.target_path)
            if not root_path.exists():
                scope.monitoring_status = "error"
                scope.error_message = "Root target path does not exist."
                db.commit()
                return {"success": False, "error": scope.error_message}

            # Fetch existing active index map
            indexed_entries = (
                db.query(StorageIndexEntry)
                .filter(
                    StorageIndexEntry.drive_letter == scope.drive_letter,
                    StorageIndexEntry.status == "active",
                )
                .all()
            )
            indexed_map = {e.canonical_path: e for e in indexed_entries}

            seen_paths: set[str] = set()
            reconciled_created = 0
            reconciled_modified = 0
            reconciled_deleted = 0

            # Single-pass filesystem metadata walk
            for root, dirs, files in os.walk(str(root_path)):
                current_dir = Path(root)
                can_traverse, _ = default_scanner_policy.evaluate_directory(current_dir)
                if not can_traverse:
                    dirs.clear()
                    continue

                for f_name in files:
                    file_path = current_dir / f_name
                    can_index, _ = default_scanner_policy.evaluate_file(file_path)
                    if not can_index:
                        continue

                    try:
                        c_path = str(file_path.resolve())
                        seen_paths.add(c_path)
                        st = file_path.stat()
                        cur_size = st.st_size
                        cur_mtime = datetime.fromtimestamp(st.st_mtime, tz=UTC)
                    except (OSError, PermissionError):
                        continue

                    entry = indexed_map.get(c_path)
                    e_mtime = entry.modified_time if entry else None
                    if e_mtime and e_mtime.tzinfo is not None:
                        e_mtime = e_mtime.replace(tzinfo=None)
                    cur_mtime_naive = datetime.fromtimestamp(st.st_mtime)

                    if not entry:
                        # File exists on disk but was missed in index
                        self.process_change_event("created", c_path, db=db)
                        reconciled_created += 1
                    elif entry.size_bytes != cur_size or (
                        e_mtime and abs((e_mtime - cur_mtime_naive).total_seconds()) > 2.0
                    ):
                        # File modified on disk while FileMind was closed
                        self.process_change_event("modified", c_path, db=db)
                        reconciled_modified += 1

            # Detect deleted files (present in index, missing on disk)
            for path_str, entry in indexed_map.items():
                if path_str not in seen_paths:
                    entry.status = "deleted"
                    reconciled_deleted += 1

            scope.monitoring_status = "active"
            scope.last_reconciled_at = datetime.now(UTC)
            scope.error_message = None
            db.commit()

            self._cache_analytics.pop(scope.drive_letter, None)
            return {
                "success": True,
                "reconciled_created": reconciled_created,
                "reconciled_modified": reconciled_modified,
                "reconciled_deleted": reconciled_deleted,
            }
        except Exception as e:
            logger.error("Reconciliation failed for scope %s: %s", scope_id, e, exc_info=True)
            db.rollback()
            scope = db.query(StorageMonitorScope).filter(StorageMonitorScope.id == scope_id).first()
            if scope:
                scope.monitoring_status = "error"
                scope.error_message = str(e)
                db.commit()
            return {"success": False, "error": str(e)}
        finally:
            db.close()

    def get_incremental_analytics(
        self, drive_letter: str | None = None, force_refresh: bool = False
    ) -> dict[str, Any]:
        """Calculates storage overview, category footprints, and zero double-counting savings.

        Uses the persistent StorageIndexEntry index for instant response times.
        """
        target_drive = (drive_letter or drive_service.system_drive).upper()
        if not target_drive.endswith(":"):
            target_drive += ":"

        now = time.time()
        if not force_refresh and target_drive in self._cache_analytics:
            cache_time, cached_val = self._cache_analytics[target_drive]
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

            # 2. Scope monitoring status
            scope = (
                db.query(StorageMonitorScope)
                .filter(
                    StorageMonitorScope.drive_letter == target_drive,
                    StorageMonitorScope.baseline_status == "completed",
                )
                .order_by(StorageMonitorScope.id.desc())
                .first()
                or db.query(StorageMonitorScope)
                .filter(StorageMonitorScope.drive_letter == target_drive)
                .order_by(StorageMonitorScope.id.desc())
                .first()
            )

            # 3. Query indexed active entries
            entries = (
                db.query(StorageIndexEntry)
                .filter(
                    StorageIndexEntry.drive_letter == target_drive,
                    StorageIndexEntry.status == "active",
                )
                .all()
            )

            # Duplicate calculation without double counting
            dup_groups: dict[str, list[StorageIndexEntry]] = defaultdict(list)
            for e in entries:
                if e.duplicate_group and not e.is_directory:
                    dup_groups[e.duplicate_group].append(e)

            duplicate_bytes = 0
            duplicate_files_count = 0
            duplicate_entry_ids: set[int] = set()
            for _grp, items in dup_groups.items():
                if len(items) > 1:
                    redundant_count = len(items) - 1
                    sz = items[0].size_bytes
                    duplicate_bytes += redundant_count * sz
                    duplicate_files_count += redundant_count
                    for copy in items[1:]:
                        duplicate_entry_ids.add(copy.id)

            # Potentially unwanted files (excluding duplicate_entry_ids for zero double-counting)
            potentially_unwanted_bytes = 0
            potentially_unwanted_count = 0
            empty_files_count = 0
            empty_folders_count = 0
            cat_dist: dict[str, int] = defaultdict(int)

            for e in entries:
                if e.is_directory:
                    if e.is_empty:
                        empty_folders_count += 1
                    continue

                sz = e.size_bytes
                if sz == 0:
                    empty_files_count += 1

                cat_dist[e.file_type or "Other"] += sz

                if e.id in duplicate_entry_ids:
                    continue  # Zero double-counting

                if e.is_unwanted:
                    potentially_unwanted_bytes += sz
                    potentially_unwanted_count += 1

            # Large assets and archive candidates
            large_entries = [e for e in entries if not e.is_directory and e.is_large]
            large_files_count = len(large_entries)

            archive_candidates = [e for e in entries if not e.is_directory and e.is_archive_candidate]
            archive_candidates_count = len(archive_candidates)
            archive_candidates_bytes = sum(e.size_bytes for e in archive_candidates)

            # Top 25 largest files
            sorted_entries = sorted(
                [e for e in entries if not e.is_directory],
                key=lambda x: x.size_bytes,
                reverse=True,
            )
            largest_files = [
                {
                    "name": e.name,
                    "path": e.canonical_path,
                    "size_bytes": e.size_bytes,
                    "category": e.file_type or "Other",
                    "last_modified": e.modified_time or e.created_time or datetime.now(UTC),
                }
                for e in sorted_entries[:25]
            ]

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
                "confirmed_reclaimable_bytes": 0,
                # Incremental monitoring state
                "baseline_status": scope.baseline_status if scope else "not_started",
                "monitoring_status": scope.monitoring_status if scope else "idle",
                "total_indexed": len(entries),
                "new_duplicates_detected": scope.new_duplicates_count if scope else 0,
                "new_empty_detected": scope.new_empty_count if scope else 0,
                "new_large_detected": scope.new_large_count if scope else 0,
                "last_reconciled_at": scope.last_reconciled_at if scope else None,
                "last_baseline_at": scope.last_baseline_at if scope else None,
            }

            self._cache_analytics[target_drive] = (now, result)
            return result
        finally:
            db.close()

    def get_files_by_category(
        self,
        category: str,
        drive_letter: str | None = None,
        limit: int = 250,
        offset: int = 0,
        search: str | None = None,
    ) -> dict[str, Any]:
        """Queries actual indexed files belonging to any Storage Overview or Breakdown category."""
        target_drive = (drive_letter or drive_service.system_drive).upper()
        if not target_drive.endswith(":"):
            target_drive += ":"

        db = SessionLocal()
        try:
            cat = category.strip().lower()

            # First, check if StorageIndexEntry has entries for this drive
            index_count = (
                db.query(func.count(StorageIndexEntry.id))
                .filter(StorageIndexEntry.drive_letter == target_drive, StorageIndexEntry.status == "active")
                .scalar()
                or 0
            )

            files: list[dict[str, Any]] = []
            total_count = 0
            total_bytes = 0

            if index_count > 0:
                q = db.query(StorageIndexEntry).filter(
                    StorageIndexEntry.drive_letter == target_drive,
                    StorageIndexEntry.status == "active",
                )

                # Apply category filters
                if cat in ("image", "images"):
                    q = q.filter(StorageIndexEntry.file_type.ilike("%image%"), StorageIndexEntry.is_directory == False)
                elif cat in ("doc", "docs", "document", "documents"):
                    q = q.filter(StorageIndexEntry.file_type.ilike("%document%"), StorageIndexEntry.is_directory == False)
                elif cat in ("dev", "development", "code"):
                    q = q.filter(StorageIndexEntry.file_type.in_(["Code", "Development"]), StorageIndexEntry.is_directory == False)
                elif cat in ("video", "videos"):
                    q = q.filter(StorageIndexEntry.file_type.ilike("%video%"), StorageIndexEntry.is_directory == False)
                elif cat in ("audio", "music"):
                    q = q.filter(StorageIndexEntry.file_type.ilike("%audio%"), StorageIndexEntry.is_directory == False)
                elif cat in ("archive", "archives"):
                    q = q.filter(StorageIndexEntry.file_type.ilike("%archive%"), StorageIndexEntry.is_directory == False)
                elif cat in ("other",):
                    q = q.filter(StorageIndexEntry.file_type == "Other", StorageIndexEntry.is_directory == False)
                elif cat in ("empty", "empty_items"):
                    q = q.filter(or_(StorageIndexEntry.is_empty == True, StorageIndexEntry.size_bytes == 0))
                elif cat in ("unnecessary", "unnecessary_files", "temporary", "temp"):
                    q = q.filter(StorageIndexEntry.is_unwanted == True, StorageIndexEntry.is_directory == False)
                elif cat in ("large", "large_assets"):
                    q = q.filter(or_(StorageIndexEntry.is_large == True, StorageIndexEntry.size_bytes > LARGE_FILE_THRESHOLD_BYTES), StorageIndexEntry.is_directory == False)
                elif cat in ("archive_candidates", "candidates"):
                    q = q.filter(StorageIndexEntry.is_archive_candidate == True, StorageIndexEntry.is_directory == False)
                elif cat in ("duplicate", "duplicates"):
                    q = q.filter(StorageIndexEntry.duplicate_group != None, StorageIndexEntry.is_directory == False)

                if search and isinstance(search, str) and search.strip():
                    q = q.filter(StorageIndexEntry.name.ilike(f"%{search.strip()}%"))

                total_count = q.count()
                total_bytes = db.query(func.coalesce(func.sum(StorageIndexEntry.size_bytes), 0)).filter(q.whereclause).scalar() if q.whereclause is not None else 0

                rows = q.order_by(StorageIndexEntry.size_bytes.desc(), StorageIndexEntry.name.asc()).offset(offset).limit(limit).all()
                files = [
                    {
                        "id": r.id,
                        "name": r.name,
                        "canonical_path": r.canonical_path,
                        "size_bytes": r.size_bytes,
                        "extension": r.extension,
                        "file_type": r.file_type,
                        "modified_time": r.modified_time,
                        "is_directory": r.is_directory,
                        "is_empty": r.is_empty,
                        "is_large": r.is_large,
                        "is_unwanted": r.is_unwanted,
                        "is_archive_candidate": r.is_archive_candidate,
                        "is_protected": r.is_protected,
                        "is_project_file": r.is_project_file,
                        "duplicate_group": r.duplicate_group,
                        "status": r.status,
                    }
                    for r in rows
                ]
            else:
                # Fallback to ScannedFile
                sq = db.query(ScannedFile)
                if cat in ("image", "images"):
                    sq = sq.filter(ScannedFile.file_type.ilike("%image%"))
                elif cat in ("doc", "docs", "document", "documents"):
                    sq = sq.filter(ScannedFile.file_type.ilike("%document%"))
                elif cat in ("dev", "development", "code"):
                    sq = sq.filter(ScannedFile.file_type.in_(["Code", "Development"]))
                elif cat in ("video", "videos"):
                    sq = sq.filter(ScannedFile.file_type.ilike("%video%"))
                elif cat in ("audio", "music"):
                    sq = sq.filter(ScannedFile.file_type.ilike("%audio%"))
                elif cat in ("archive", "archives"):
                    sq = sq.filter(ScannedFile.file_type.ilike("%archive%"))
                elif cat in ("other",):
                    sq = sq.filter(ScannedFile.file_type == "Other")
                elif cat in ("empty", "empty_items"):
                    sq = sq.filter(ScannedFile.size_bytes == 0)
                elif cat in ("unnecessary", "unnecessary_files", "temporary", "temp"):
                    sq = sq.filter(ScannedFile.extension.in_(CLEANUP_CANDIDATE_EXTENSIONS))
                elif cat in ("large", "large_assets", "archive_candidates", "candidates"):
                    sq = sq.filter(ScannedFile.size_bytes > LARGE_FILE_THRESHOLD_BYTES)

                if search and isinstance(search, str) and search.strip():
                    sq = sq.filter(ScannedFile.name.ilike(f"%{search.strip()}%"))

                total_count = sq.count()
                total_bytes = db.query(func.coalesce(func.sum(ScannedFile.size_bytes), 0)).filter(sq.whereclause).scalar() if sq.whereclause is not None else 0

                s_rows = sq.order_by(ScannedFile.size_bytes.desc()).offset(offset).limit(limit).all()
                files = [
                    {
                        "id": r.id,
                        "name": r.name,
                        "canonical_path": r.relative_path,
                        "size_bytes": r.size_bytes,
                        "extension": r.extension,
                        "file_type": r.file_type,
                        "modified_time": r.modified_at,
                        "is_directory": False,
                        "is_empty": r.size_bytes == 0,
                        "is_large": r.size_bytes > LARGE_FILE_THRESHOLD_BYTES,
                        "is_unwanted": r.extension.lower() in CLEANUP_CANDIDATE_EXTENSIONS,
                        "is_archive_candidate": r.size_bytes > LARGE_FILE_THRESHOLD_BYTES,
                        "is_protected": False,
                        "is_project_file": False,
                        "duplicate_group": None,
                        "status": "active",
                    }
                    for r in s_rows
                ]

            return {
                "category": category,
                "drive_letter": target_drive,
                "total_count": total_count,
                "total_bytes": total_bytes,
                "files": files,
            }
        finally:
            db.close()

    def keep_files(self, paths: list[str], drive_letter: str | None = None) -> dict[str, Any]:
        """Preserves selected files from cleanup: disbands duplicate groups, clears unwanted flag, logs to journal."""
        if not paths:
            return {"success": True, "count_kept": 0, "message": "No files selected.", "kept_items": []}

        target_drive = (drive_letter or drive_service.system_drive).upper()
        if not target_drive.endswith(":"):
            target_drive += ":"

        db = SessionLocal()
        kept_paths: list[str] = []
        try:
            for p_str in paths:
                try:
                    c_path = str(Path(p_str).resolve())
                except Exception:
                    c_path = p_str

                entry = (
                    db.query(StorageIndexEntry)
                    .filter(StorageIndexEntry.canonical_path == c_path)
                    .first()
                )
                if entry:
                    entry.is_unwanted = False
                    entry.duplicate_group = None
                    entry.updated_at = datetime.now(UTC)

                # Dismiss any pending recommendation for this path
                recs = (
                    db.query(StorageRecommendation)
                    .filter(StorageRecommendation.target_path == c_path, StorageRecommendation.status == "pending")
                    .all()
                )
                for rec in recs:
                    rec.status = "dismissed"

                # Record in FileOperationJournal
                journal_entry = FileOperationJournal(
                    operation_type="storage_item_kept",
                    source_path=c_path,
                    destination_path="[kept]",
                    status="completed",
                    executed_at=datetime.now(UTC),
                )
                db.add(journal_entry)
                kept_paths.append(c_path)

            db.commit()
            self._cache_analytics.pop(target_drive, None)
            return {
                "success": True,
                "count_kept": len(kept_paths),
                "message": f"Successfully preserved {len(kept_paths)} items. These files are now exempted from cleanup.",
                "kept_items": kept_paths,
            }
        except Exception as e:
            db.rollback()
            logger.error("Failed to execute keep_files: %s", e, exc_info=True)
            return {"success": False, "count_kept": 0, "error": str(e)}
        finally:
            db.close()


class ContinuousFilesystemMonitor:
    """Background monitoring daemon observing Windows filesystem changes via watchfiles."""

    def __init__(self, service: IncrementalStorageService) -> None:
        self.service = service
        self._stop_events: dict[str, threading.Event] = {}
        self._threads: dict[str, threading.Thread] = {}
        self._is_paused: dict[str, bool] = {}
        self._lock = threading.Lock()

    def start_monitoring(self, drive_letter: str, target_path: str | None = None) -> bool:
        """Starts a background directory change watcher thread for the specified path."""
        drive = drive_letter.upper()
        if not drive.endswith(":"):
            drive += ":"
        watch_path = target_path or f"{drive}\\"

        with self._lock:
            if drive in self._threads and self._threads[drive].is_alive():
                self._is_paused[drive] = False
                return True

            stop_event = threading.Event()
            self._stop_events[drive] = stop_event
            self._is_paused[drive] = False

            t = threading.Thread(
                target=self._watcher_loop,
                args=(drive, watch_path, stop_event),
                daemon=True,
                name=f"FileMindMonitor-{drive}",
            )
            self._threads[drive] = t
            t.start()
            logger.info("Started filesystem change monitoring for %s on %s", drive, watch_path)
            return True

    def pause_monitoring(self, drive_letter: str) -> bool:
        drive = drive_letter.upper()
        if not drive.endswith(":"):
            drive += ":"
        with self._lock:
            self._is_paused[drive] = True
            logger.info("Paused filesystem monitoring for %s", drive)
            return True

    def resume_monitoring(self, drive_letter: str) -> bool:
        drive = drive_letter.upper()
        if not drive.endswith(":"):
            drive += ":"
        with self._lock:
            self._is_paused[drive] = False
            logger.info("Resumed filesystem monitoring for %s", drive)
            return True

    def stop_monitoring(self, drive_letter: str) -> bool:
        drive = drive_letter.upper()
        if not drive.endswith(":"):
            drive += ":"
        with self._lock:
            event = self._stop_events.get(drive)
            if event:
                event.set()
            self._threads.pop(drive, None)
            self._stop_events.pop(drive, None)
            self._is_paused.pop(drive, None)
            logger.info("Stopped filesystem monitoring for %s", drive)
            return True

    def is_active(self, drive_letter: str) -> bool:
        drive = drive_letter.upper()
        if not drive.endswith(":"):
            drive += ":"
        with self._lock:
            t = self._threads.get(drive)
            return bool(t and t.is_alive() and not self._is_paused.get(drive, False))

    def _watcher_loop(self, drive: str, watch_path: str, stop_event: threading.Event) -> None:
        """Background thread executing watchfiles loop with debouncing and bounded batching."""
        try:
            for changes in watch(
                watch_path,
                stop_event=stop_event,
                debounce=400,
                rust_timeout=1000,
                recursive=True,
                ignore_permission_denied=True,
            ):
                if stop_event.is_set():
                    break
                if self._is_paused.get(drive, False):
                    continue

                for change_type, changed_path in changes:
                    if stop_event.is_set():
                        break

                    ev_str = "modified"
                    if change_type == Change.added:
                        ev_str = "created"
                    elif change_type == Change.deleted:
                        ev_str = "deleted"

                    self.service.process_change_event(ev_str, changed_path)

        except Exception as e:
            logger.error("Watcher loop encountered error for %s: %s", drive, e, exc_info=True)


# Global singletons
incremental_storage_service = IncrementalStorageService()
filesystem_monitor = ContinuousFilesystemMonitor(incremental_storage_service)
