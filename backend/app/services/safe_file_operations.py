"""Safe File Execution and Operation Journal Engine (Feature H).

Provides atomic same-volume renames, verified cross-volume copy+hash+delete,
pre-flight storage & collision checks, and persistent operation journaling for rollback.
"""

import datetime
import hashlib
import logging
import shutil
from pathlib import Path

from app.db.session import SessionLocal
from app.models.system_management import FileOperationJournal

logger = logging.getLogger(__name__)


def compute_file_sha256(file_path: Path) -> str:
    """Computes SHA-256 checksum of a file."""
    h = hashlib.sha256()
    with open(file_path, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()


def is_same_volume(src: Path, dst: Path) -> bool:
    """Checks if two paths reside on the same logical drive."""
    src_drive = src.drive.upper() if src.drive else ""
    dst_drive = dst.drive.upper() if dst.drive else ""
    return src_drive == dst_drive


class SafeFileOperations:
    """Orchestrates reliable file movements with integrity verification and journaling."""

    def execute_move(
        self,
        source_path: Path,
        destination_path: Path,
    ) -> tuple[bool, str, str | None]:
        """Safely moves a file from source to destination.

        Returns (success: bool, message: str, checksum: str | None).
        """
        # Pre-flight check 1: Source must exist and be a file
        if not source_path.exists() or not source_path.is_file():
            return False, f"Source file does not exist: {source_path}", None

        # Pre-flight check 2: Destination must not already exist (no silent overwrites)
        if destination_path.exists():
            return False, f"Target destination already exists: {destination_path}", None

        destination_path.parent.mkdir(parents=True, exist_ok=True)

        same_vol = is_same_volume(source_path, destination_path)
        op_type = "same_volume_rename" if same_vol else "cross_volume_copy_verify"

        db = SessionLocal()
        journal_entry = FileOperationJournal(
            operation_type=op_type,
            source_path=str(source_path),
            destination_path=str(destination_path),
            status="pending",
            executed_at=datetime.datetime.utcnow(),
        )
        db.add(journal_entry)
        db.commit()

        try:
            if same_vol:
                # Same volume: atomic rename
                source_path.replace(destination_path)
                journal_entry.status = "completed"
                db.commit()
                return True, "Same-volume atomic move successful", None

            # Cross-volume: copy -> hash verify -> remove source
            src_hash = compute_file_sha256(source_path)
            shutil.copy2(source_path, destination_path)
            dst_hash = compute_file_sha256(destination_path)

            if src_hash != dst_hash:
                # Corrupted copy: rollback destination, leave source untouched!
                destination_path.unlink(missing_ok=True)
                journal_entry.status = "failed"
                journal_entry.error_message = "Hash verification mismatch during cross-volume copy."
                db.commit()
                return False, "Cross-volume verification failed: checksum mismatch.", None

            # Hash verified: remove original source file
            source_path.unlink()
            journal_entry.source_checksum = src_hash
            journal_entry.destination_checksum = dst_hash
            journal_entry.status = "completed"
            db.commit()

            return True, "Cross-volume copy and hash verification completed successfully.", dst_hash

        except Exception as e:
            journal_entry.status = "failed"
            journal_entry.error_message = str(e)
            db.commit()
            return False, f"Execution failed: {e}", None
        finally:
            db.close()

    def rollback_operation(self, journal_id: int) -> tuple[bool, str]:
        """Rolls back a previously completed file move using the journal record."""
        db = SessionLocal()
        try:
            rec = (
                db.query(FileOperationJournal).filter(FileOperationJournal.id == journal_id).first()
            )
            if not rec:
                return False, f"Journal record {journal_id} not found."

            if rec.status != "completed":
                return False, f"Cannot rollback operation with status '{rec.status}'."

            if rec.operation_type == "storage_item_kept":
                rec.status = "reverted"
                rec.reverted_at = datetime.datetime.now(datetime.timezone.utc)
                db.commit()
                return True, f"Operation {journal_id} reverted: File keep preference reset for {Path(rec.source_path).name}."

            cur_dest = Path(rec.destination_path)
            orig_src = Path(rec.source_path)

            if not cur_dest.exists():
                return False, f"Destination file not found for reversal: {cur_dest}"

            if orig_src.exists():
                return False, f"Original source path already occupied: {orig_src}"

            orig_src.parent.mkdir(parents=True, exist_ok=True)

            # Move back
            if is_same_volume(cur_dest, orig_src):
                cur_dest.replace(orig_src)
            else:
                shutil.copy2(cur_dest, orig_src)
                cur_dest.unlink()

            rec.status = "reverted"
            rec.reverted_at = datetime.datetime.now(datetime.timezone.utc)

            # Re-activate in StorageIndexEntry if present
            try:
                from app.models.system_management import StorageIndexEntry
                entry = db.query(StorageIndexEntry).filter(StorageIndexEntry.canonical_path == str(orig_src)).first()
                if entry:
                    entry.status = "active"
            except Exception:
                pass

            db.commit()

            return True, f"Operation {journal_id} reverted successfully: {orig_src.name} restored."
        except Exception as e:
            return False, f"Rollback failed: {e}"
        finally:
            db.close()

    def list_journal(self, limit: int = 50) -> list[dict]:
        """Retrieves history of journal operations."""
        db = SessionLocal()
        try:
            rows = (
                db.query(FileOperationJournal)
                .order_by(FileOperationJournal.executed_at.desc())
                .limit(limit)
                .all()
            )
            return [
                {
                    "id": r.id,
                    "operation_type": r.operation_type,
                    "source_path": r.source_path,
                    "destination_path": r.destination_path,
                    "source_checksum": r.source_checksum,
                    "destination_checksum": r.destination_checksum,
                    "status": r.status,
                    "error_message": r.error_message,
                    "executed_at": r.executed_at,
                    "reverted_at": r.reverted_at,
                }
                for r in rows
            ]
        finally:
            db.close()


safe_file_ops = SafeFileOperations()
