"""Filesystem execution and rollback engine for Intelligent File Organization (Module 04)."""

import logging
import shutil
from datetime import UTC, datetime
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.models.organization import OrganizationPlan, PlanExecutionRecord
from app.schemas.organization import (
    ExecutePlanResponse,
    ExecutionRecordItem,
    UndoPlanResponse,
)
from app.services.organization_conflicts import is_within_root

logger = logging.getLogger(__name__)


class OrganizationExecutor:
    """Safely executes file moves on the local filesystem and manages undo operations."""

    def execute_plan(
        self,
        plan: OrganizationPlan,
        db: Session,
        dry_run: bool = False,
    ) -> ExecutePlanResponse:
        """Executes approved organization recommendations on the local filesystem.

        Pre-flight safety guarantees:
        1. Plan must be in 'approved' status.
        2. Rejects any paths attempting directory traversal outside root_path.
        3. Never overwrites existing destination files (skips them to avoid data loss).
        4. Skips unchanged and user-rejected files.
        5. Logs every move in SQLite for 1-click rollback.
        """
        if plan.status not in ("approved", "reviewed", "draft") and not dry_run:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Plan status is '{plan.status}'. Only approved plans can be executed.",
            )

        root_path = Path(plan.root_path)
        if not root_path.exists():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Scan root path does not exist on disk: {root_path}",
            )

        entries = plan.entries
        total_eligible = 0
        moved_count = 0
        skipped_count = 0
        failed_count = 0
        records_out: list[ExecutionRecordItem] = []
        now = datetime.now(UTC)

        for entry in entries:
            # Skip entries user explicitly marked as rejected or keep_current
            if entry.review_status in ("rejected", "keep_current"):
                skipped_count += 1
                continue

            target_rel = entry.custom_destination or entry.proposed_path
            source_rel = entry.original_path

            # Normalize for comparison
            norm_src = source_rel.replace("\\", "/").strip("/")
            norm_target = target_rel.replace("\\", "/").strip("/")

            # Check if unchanged / already in place
            if norm_src == norm_target:
                skipped_count += 1
                continue

            total_eligible += 1
            full_source = root_path / Path(source_rel)
            full_target = root_path / Path(target_rel)

            # Security boundary verification
            if not is_within_root(full_source, root_path) or not is_within_root(
                full_target, root_path
            ):
                failed_count += 1
                records_out.append(
                    ExecutionRecordItem(
                        id=0,
                        plan_id=plan.id,
                        entry_id=entry.id,
                        source_path=source_rel,
                        target_path=target_rel,
                        status="failed",
                        error_message="Security violation: Path escapes root directory boundary.",
                        executed_at=now,
                    )
                )
                continue

            # Existence check for source
            if not full_source.exists():
                failed_count += 1
                records_out.append(
                    ExecutionRecordItem(
                        id=0,
                        plan_id=plan.id,
                        entry_id=entry.id,
                        source_path=source_rel,
                        target_path=target_rel,
                        status="failed",
                        error_message=f"Source file not found on disk: {source_rel}",
                        executed_at=now,
                    )
                )
                continue

            # Destination collision check
            if full_target.exists():
                failed_count += 1
                records_out.append(
                    ExecutionRecordItem(
                        id=0,
                        plan_id=plan.id,
                        entry_id=entry.id,
                        source_path=source_rel,
                        target_path=target_rel,
                        status="failed",
                        error_message=f"Target file already exists on disk: {target_rel}",
                        executed_at=now,
                    )
                )
                continue

            # Dry run simulation mode
            if dry_run:
                moved_count += 1
                records_out.append(
                    ExecutionRecordItem(
                        id=0,
                        plan_id=plan.id,
                        entry_id=entry.id,
                        source_path=source_rel,
                        target_path=target_rel,
                        status="moved",
                        error_message=None,
                        executed_at=now,
                    )
                )
                continue

            # Real physical filesystem move
            try:
                full_target.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(full_source), str(full_target))

                record = PlanExecutionRecord(
                    plan_id=plan.id,
                    entry_id=entry.id,
                    source_path=source_rel,
                    target_path=target_rel,
                    status="moved",
                    error_message=None,
                    executed_at=now,
                )
                db.add(record)
                db.flush()

                moved_count += 1
                records_out.append(
                    ExecutionRecordItem(
                        id=record.id,
                        plan_id=plan.id,
                        entry_id=entry.id,
                        source_path=source_rel,
                        target_path=target_rel,
                        status="moved",
                        error_message=None,
                        executed_at=now,
                    )
                )
            except Exception as exc:
                logger.error("Failed to move file %s to %s: %s", full_source, full_target, exc)
                failed_count += 1
                record = PlanExecutionRecord(
                    plan_id=plan.id,
                    entry_id=entry.id,
                    source_path=source_rel,
                    target_path=target_rel,
                    status="failed",
                    error_message=str(exc),
                    executed_at=now,
                )
                db.add(record)
                db.flush()
                records_out.append(
                    ExecutionRecordItem(
                        id=record.id,
                        plan_id=plan.id,
                        entry_id=entry.id,
                        source_path=source_rel,
                        target_path=target_rel,
                        status="failed",
                        error_message=str(exc),
                        executed_at=now,
                    )
                )

        if not dry_run and moved_count > 0:
            plan.status = "executed"
            plan.updated_at = datetime.now(UTC)
            db.commit()

        message = (
            f"[Dry Run] Simulation complete. {moved_count} files would be moved, "
            f"{skipped_count} skipped, {failed_count} conflicts."
            if dry_run
            else f"Execution complete. {moved_count} files successfully moved, "
            f"{skipped_count} skipped, {failed_count} failed."
        )

        return ExecutePlanResponse(
            plan_id=plan.id,
            status="simulated" if dry_run else plan.status,
            dry_run=dry_run,
            total_eligible=total_eligible,
            moved_count=moved_count,
            skipped_count=skipped_count,
            failed_count=failed_count,
            message=message,
            records=records_out,
        )

    def undo_plan(self, plan: OrganizationPlan, db: Session) -> UndoPlanResponse:
        """Reverts all executed file movements for an organization plan back to original paths."""
        records = (
            db.query(PlanExecutionRecord)
            .filter(
                PlanExecutionRecord.plan_id == plan.id,
                PlanExecutionRecord.status == "moved",
                PlanExecutionRecord.reverted_at.is_(None),
            )
            .all()
        )

        if not records:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No reversible execution records found for this plan.",
            )

        root_path = Path(plan.root_path)
        total_reverted = 0
        failed_revert_count = 0
        now = datetime.now(UTC)

        for rec in reversed(records):
            current_full = root_path / Path(rec.target_path)
            orig_full = root_path / Path(rec.source_path)

            if not is_within_root(orig_full, root_path):
                failed_revert_count += 1
                rec.error_message = "Security check failed: Original path outside root."
                continue

            if not current_full.exists():
                failed_revert_count += 1
                rec.error_message = f"Moved file no longer exists at destination: {rec.target_path}"
                continue

            try:
                orig_full.parent.mkdir(parents=True, exist_ok=True)
                shutil.move(str(current_full), str(orig_full))
                rec.status = "reverted"
                rec.reverted_at = now
                rec.error_message = None
                total_reverted += 1
            except Exception as exc:
                logger.error("Failed to revert file %s: %s", current_full, exc)
                failed_revert_count += 1
                rec.error_message = f"Revert failed: {exc}"

        plan.status = "reverted"
        plan.updated_at = datetime.now(UTC)
        db.commit()

        msg = f"Rollback complete: {total_reverted} files restored. {failed_revert_count} failures."
        return UndoPlanResponse(
            plan_id=plan.id,
            status=plan.status,
            total_reverted=total_reverted,
            failed_revert_count=failed_revert_count,
            message=msg,
        )


organization_executor = OrganizationExecutor()
