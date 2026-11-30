"""FileMind Filesystem Scanner Engine.

Strictly read-only, non-destructive, boundary-restricted file scanner.
Traverses explicitly chosen directory targets without following symlinks
or crossing outside the specified root boundary.
"""

import datetime
import logging
import os
import stat
import threading
from collections.abc import Callable
from pathlib import Path

from app.core.classification import classify_extension
from app.db.session import SessionLocal
from app.models.scan import ScanError, ScannedFile, ScanSession
from app.models.system_management import DiscoveredDrive
from app.services.scanner_policy import ScannerPolicy, default_scanner_policy

logger = logging.getLogger(__name__)

BATCH_SIZE = 500


class FileScannerService:
    """Service that manages directory traversal, metadata extraction, batching, and progress."""

    def __init__(self) -> None:
        self._cancellation_events: dict[str, threading.Event] = {}
        self._lock = threading.Lock()

    def register_scan(self, scan_id: str) -> None:
        with self._lock:
            self._cancellation_events[scan_id] = threading.Event()

    def cancel_scan(self, scan_id: str) -> bool:
        with self._lock:
            event = self._cancellation_events.get(scan_id)
            if event:
                event.set()
                return True
            return False

    def is_cancelled(self, scan_id: str) -> bool:
        with self._lock:
            event = self._cancellation_events.get(scan_id)
            return event.is_set() if event else False

    def cleanup_scan(self, scan_id: str) -> None:
        with self._lock:
            self._cancellation_events.pop(scan_id, None)

    def scan_directory(
        self,
        scan_id: str,
        root_path_str: str,
        progress_callback: Callable[[int, int, int, int], None] | None = None,
        policy: ScannerPolicy | None = None,
    ) -> None:
        """Executes a synchronous, bounded scan of the given root directory.

        Saves metadata in batches into SQLite.
        Runs safely in a worker thread so the FastAPI async loop remains unblocked.
        """
        db = SessionLocal()
        session = db.query(ScanSession).filter(ScanSession.id == scan_id).first()
        if not session:
            db.close()
            return

        session.status = "running"
        db.commit()

        total_files = 0
        total_directories = 0
        total_size = 0
        error_count = 0

        pending_files: list[ScannedFile] = []
        pending_errors: list[ScanError] = []

        try:
            canonical_root = Path(root_path_str).resolve(strict=True)
            if not canonical_root.is_dir():
                raise NotADirectoryError(f"Target is not a directory: {canonical_root}")
        except Exception as e:
            logger.error("Failed to resolve scan root %s: %s", root_path_str, e)
            session.status = "failed"
            session.completed_at = datetime.datetime.utcnow()
            err = ScanError(
                scan_id=scan_id,
                relative_path="",
                error_type=type(e).__name__,
                message=str(e),
                occurred_at=datetime.datetime.utcnow(),
            )
            db.add(err)
            db.commit()
            db.close()
            self.cleanup_scan(scan_id)
            return

        # Stack-based depth traversal (prevents recursion limits)
        dirs_to_visit = [canonical_root]

        def flush_batch() -> None:
            nonlocal pending_files, pending_errors
            if pending_files:
                db.bulk_save_objects(pending_files)
                pending_files = []
            if pending_errors:
                db.bulk_save_objects(pending_errors)
                pending_errors = []
            session.total_files = total_files
            session.total_directories = total_directories
            session.total_size_bytes = total_size
            session.error_count = error_count
            db.commit()

        try:
            while dirs_to_visit:
                if self.is_cancelled(scan_id):
                    logger.info("Scan %s received cancellation request.", scan_id)
                    break

                current_dir = dirs_to_visit.pop()

                # Verify current_dir stays inside canonical_root (boundary safety check)
                try:
                    current_dir.relative_to(canonical_root)
                except ValueError:
                    logger.warning("Directory traversal escaped boundary: %s", current_dir)
                    continue

                try:
                    with os.scandir(current_dir) as iterator:
                        for entry in iterator:
                            if self.is_cancelled(scan_id):
                                break

                            entry_path = Path(entry.path)

                            # Strictly ignore symlinks and Windows junctions to prevent loop escapes
                            try:
                                is_sym = entry.is_symlink()
                            except OSError:
                                is_sym = False

                            if is_sym:
                                continue

                            try:
                                is_directory = entry.is_dir(follow_symlinks=False)
                            except OSError as err:
                                error_count += 1
                                pending_errors.append(
                                    ScanError(
                                        scan_id=scan_id,
                                        relative_path=str(entry_path.relative_to(canonical_root)),
                                        error_type="PermissionError",
                                        message=str(err),
                                        occurred_at=datetime.datetime.utcnow(),
                                    )
                                )
                                continue

                            if is_directory:
                                active_policy = policy or default_scanner_policy
                                can_traverse, reason = active_policy.evaluate_directory(
                                    entry_path, canonical_root
                                )
                                if not can_traverse:
                                    pending_errors.append(
                                        ScanError(
                                            scan_id=scan_id,
                                            relative_path=str(
                                                entry_path.relative_to(canonical_root)
                                            ),
                                            error_type="SkippedPolicy",
                                            message=reason,
                                            occurred_at=datetime.datetime.utcnow(),
                                        )
                                    )
                                    continue
                                total_directories += 1
                                dirs_to_visit.append(entry_path)
                            else:
                                active_policy = policy or default_scanner_policy
                                can_index, _ = active_policy.evaluate_file(entry_path)
                                if not can_index:
                                    continue
                                total_files += 1
                                try:
                                    st = entry.stat(follow_symlinks=False)
                                    file_size = st.st_size
                                    total_size += file_size

                                    created_time = datetime.datetime.utcfromtimestamp(st.st_ctime)
                                    modified_time = datetime.datetime.utcfromtimestamp(st.st_mtime)
                                    accessed_time = datetime.datetime.utcfromtimestamp(st.st_atime)

                                    rel_path = str(entry_path.relative_to(canonical_root))
                                    parent_rel = str(entry_path.parent.relative_to(canonical_root))
                                    if parent_rel == ".":
                                        parent_rel = ""

                                    is_hidden = False
                                    is_readonly = False

                                    # Windows file attributes check
                                    if hasattr(st, "st_file_attributes"):
                                        is_hidden = bool(
                                            st.st_file_attributes & stat.FILE_ATTRIBUTE_HIDDEN
                                        )
                                        is_readonly = bool(
                                            st.st_file_attributes & stat.FILE_ATTRIBUTE_READONLY
                                        )
                                    else:
                                        is_hidden = entry.name.startswith(".")

                                    ext = entry_path.suffix.lstrip(".").lower()
                                    category = classify_extension(ext)

                                    scanned_file = ScannedFile(
                                        scan_id=scan_id,
                                        name=entry.name,
                                        extension=ext,
                                        file_type=category,
                                        size_bytes=file_size,
                                        created_at=created_time,
                                        modified_at=modified_time,
                                        accessed_at=accessed_time,
                                        relative_path=rel_path,
                                        parent_path=parent_rel,
                                        is_hidden=is_hidden,
                                        is_readonly=is_readonly,
                                        is_symlink=False,
                                        scan_status="ok",
                                    )
                                    pending_files.append(scanned_file)

                                except (PermissionError, OSError) as ferr:
                                    error_count += 1
                                    pending_errors.append(
                                        ScanError(
                                            scan_id=scan_id,
                                            relative_path=str(
                                                entry_path.relative_to(canonical_root)
                                            ),
                                            error_type=type(ferr).__name__,
                                            message=str(ferr),
                                            occurred_at=datetime.datetime.utcnow(),
                                        )
                                    )

                                if (
                                    len(pending_files) >= BATCH_SIZE
                                    or len(pending_errors) >= BATCH_SIZE
                                ):
                                    flush_batch()
                                    if progress_callback:
                                        progress_callback(
                                            total_files, total_directories, total_size, error_count
                                        )

                except (PermissionError, OSError) as dir_err:
                    error_count += 1
                    rel_dir = ""
                    try:
                        rel_dir = str(current_dir.relative_to(canonical_root))
                    except ValueError:
                        rel_dir = str(current_dir)

                    pending_errors.append(
                        ScanError(
                            scan_id=scan_id,
                            relative_path=rel_dir,
                            error_type=type(dir_err).__name__,
                            message=str(dir_err),
                            occurred_at=datetime.datetime.utcnow(),
                        )
                    )

            # Final flush of residual records
            flush_batch()

            session.completed_at = datetime.datetime.utcnow()
            if self.is_cancelled(scan_id):
                session.status = "cancelled"
            elif error_count > 0:
                session.status = "completed_with_errors"
            else:
                session.status = "completed"

            # Update drive last scanned timestamp if root is a drive letter
            drive_letter = canonical_root.drive or (
                str(canonical_root)[:2] if len(str(canonical_root)) >= 2 else ""
            )
            if drive_letter and drive_letter.endswith(":"):
                drive_rec = (
                    db.query(DiscoveredDrive)
                    .filter(DiscoveredDrive.drive_letter == drive_letter.upper())
                    .first()
                )
                if drive_rec:
                    drive_rec.last_scanned_at = datetime.datetime.utcnow()

            db.commit()

        except Exception as unhandled_err:
            logger.error("Unhandled error in scan %s: %s", scan_id, unhandled_err)
            session.status = "failed"
            session.completed_at = datetime.datetime.utcnow()
            db.commit()
        finally:
            db.close()
            self.cleanup_scan(scan_id)


# Global singleton instance
file_scanner_service = FileScannerService()
