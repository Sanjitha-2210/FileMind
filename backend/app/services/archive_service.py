"""Archive Management and Verification Service (Feature G).

Creates high-integrity ZIP archives with SHA-256 checksums, directory preservation,
integrity validation via zipfile.testzip(), and 1-click restoration.
Never deletes original files without successful verification and explicit approval.
"""

import contextlib
import datetime
import hashlib
import logging
import os
import uuid
import zipfile
from pathlib import Path
from typing import Any

from app.db.session import SessionLocal
from app.models.system_management import ArchiveRecord, FileOperationJournal

logger = logging.getLogger(__name__)


class ArchiveService:
    """Manages archive creation, integrity verification, and restoration."""

    def create_archive(
        self,
        source_path_str: str,
        archive_name: str,
        output_dir_str: str | None = None,
        delete_source_after: bool = False,
    ) -> dict[str, Any]:
        """Creates a verified ZIP archive from a target folder or file."""
        source_path = Path(source_path_str).resolve(strict=True)
        if not source_path.exists():
            raise FileNotFoundError(f"Source path does not exist: {source_path}")

        # Destination archive location
        if not archive_name.endswith(".zip"):
            archive_name += ".zip"

        if output_dir_str:
            output_dir = Path(output_dir_str).resolve()
            output_dir.mkdir(parents=True, exist_ok=True)
            archive_path = output_dir / archive_name
        else:
            archive_path = source_path.parent / archive_name

        archive_id = str(uuid.uuid4())
        original_size = self._calculate_path_size(source_path)

        # 1. Create ZIP Archive with DEFLATED compression
        with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            if source_path.is_dir():
                for root, _, files in os.walk(source_path):
                    for file in files:
                        file_p = Path(root) / file
                        arcname = file_p.relative_to(source_path)
                        zf.write(file_p, arcname=str(arcname))
            else:
                zf.write(source_path, arcname=source_path.name)

        # 2. Verify Archive Integrity (zipfile.testzip returns first corrupted file or None)
        with zipfile.ZipFile(archive_path, "r") as zf:
            corrupted = zf.testzip()
            if corrupted is not None:
                archive_path.unlink(missing_ok=True)
                raise RuntimeError(f"Archive verification failed: corrupted member '{corrupted}'")

        # 3. Calculate SHA-256 Checksum of the generated ZIP
        archive_size = archive_path.stat().st_size
        checksum = self._calculate_file_sha256(archive_path)

        # 4. Compression stats
        savings_bytes = max(0, original_size - archive_size)
        pct = round((savings_bytes / original_size) * 100, 1) if original_size > 0 else 0.0
        compression_ratio = f"{pct}%"

        # 5. Persist record in SQLite
        db = SessionLocal()
        try:
            record = ArchiveRecord(
                id=archive_id,
                name=archive_name,
                source_path=str(source_path),
                archive_path=str(archive_path),
                original_size_bytes=original_size,
                archive_size_bytes=archive_size,
                compression_ratio=compression_ratio,
                checksum_sha256=checksum,
                is_verified=True,
                status="created",
                created_at=datetime.datetime.utcnow(),
            )
            db.add(record)

            # Log to Journal
            journal = FileOperationJournal(
                operation_type="archive_create",
                source_path=str(source_path),
                destination_path=str(archive_path),
                destination_checksum=checksum,
                status="completed",
                executed_at=datetime.datetime.utcnow(),
            )
            db.add(journal)
            db.commit()
        finally:
            db.close()

        # Optional source removal only after verified integrity
        if delete_source_after:
            self._remove_source(source_path)

        return {
            "id": archive_id,
            "name": archive_name,
            "source_path": str(source_path),
            "archive_path": str(archive_path),
            "original_size_bytes": original_size,
            "archive_size_bytes": archive_size,
            "compression_ratio": compression_ratio,
            "checksum_sha256": checksum,
            "is_verified": True,
            "status": "created",
        }

    def restore_archive(self, archive_id: str, target_dir_str: str | None = None) -> dict[str, Any]:
        """Extracts and restores an archive back to original path or specified target directory."""
        db = SessionLocal()
        try:
            rec = db.query(ArchiveRecord).filter(ArchiveRecord.id == archive_id).first()
            if not rec:
                raise ValueError(f"Archive record not found: {archive_id}")

            archive_path = Path(rec.archive_path)
            if not archive_path.exists():
                raise FileNotFoundError(f"Archive file not found on disk: {archive_path}")

            # Verify checksum before restoring
            current_checksum = self._calculate_file_sha256(archive_path)
            if current_checksum != rec.checksum_sha256:
                raise ValueError(
                    "Archive checksum mismatch: file may have been modified or corrupted."
                )

            extract_target = (
                Path(target_dir_str).resolve() if target_dir_str else Path(rec.source_path)
            )
            extract_target.mkdir(parents=True, exist_ok=True)

            with zipfile.ZipFile(archive_path, "r") as zf:
                zf.extractall(extract_target)

            rec.status = "restored"
            rec.restored_at = datetime.datetime.utcnow()

            journal = FileOperationJournal(
                operation_type="archive_restore",
                source_path=str(archive_path),
                destination_path=str(extract_target),
                source_checksum=current_checksum,
                status="completed",
                executed_at=datetime.datetime.utcnow(),
            )
            db.add(journal)
            db.commit()

            return {
                "id": rec.id,
                "status": "restored",
                "extracted_to": str(extract_target),
            }
        finally:
            db.close()

    def list_archives(self) -> list[dict[str, Any]]:
        """Retrieves list of all created archives."""
        db = SessionLocal()
        try:
            rows = db.query(ArchiveRecord).order_by(ArchiveRecord.created_at.desc()).all()
            return [
                {
                    "id": r.id,
                    "name": r.name,
                    "source_path": r.source_path,
                    "archive_path": r.archive_path,
                    "original_size_bytes": r.original_size_bytes,
                    "archive_size_bytes": r.archive_size_bytes,
                    "compression_ratio": r.compression_ratio,
                    "checksum_sha256": r.checksum_sha256,
                    "is_verified": r.is_verified,
                    "status": r.status,
                    "created_at": r.created_at,
                    "restored_at": r.restored_at,
                }
                for r in rows
            ]
        finally:
            db.close()

    def _calculate_path_size(self, path: Path) -> int:
        if path.is_file():
            return path.stat().st_size
        total = 0
        for root, _, files in os.walk(path):
            for f in files:
                with contextlib.suppress(OSError, FileNotFoundError):
                    total += (Path(root) / f).stat().st_size
        return total

    def _calculate_file_sha256(self, file_path: Path) -> str:
        h = hashlib.sha256()
        with open(file_path, "rb") as f:
            while chunk := f.read(65536):
                h.update(chunk)
        return h.hexdigest()

    def _remove_source(self, path: Path) -> None:
        if path.is_file():
            path.unlink(missing_ok=True)
        elif path.is_dir():
            import shutil

            shutil.rmtree(path)


archive_service = ArchiveService()
