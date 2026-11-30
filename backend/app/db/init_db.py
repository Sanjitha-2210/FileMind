"""Database initialization and startup table migration."""

import logging

from sqlalchemy import text

from app.db.base import Base
from app.db.session import engine

logger = logging.getLogger(__name__)


def init_db() -> None:
    """Creates database tables if they do not exist and cleans interrupted scans."""
    Base.metadata.create_all(bind=engine)

    # Clean up any scans that were interrupted if the app previously shut down while running
    with engine.connect() as conn:
        try:
            # Check and migrate project_records columns if table exists
            cursor = conn.execute(text("PRAGMA table_info(project_records)"))
            cols = {row[1] for row in cursor.fetchall()}
            if cols:
                if "files_count" not in cols:
                    conn.execute(text("ALTER TABLE project_records ADD COLUMN files_count INTEGER NOT NULL DEFAULT 0"))
                if "folders_count" not in cols:
                    conn.execute(text("ALTER TABLE project_records ADD COLUMN folders_count INTEGER NOT NULL DEFAULT 0"))
                conn.commit()

            # Check and migrate application_inventory columns if table exists
            cursor_app = conn.execute(text("PRAGMA table_info(application_inventory)"))
            app_cols = {row[1] for row in cursor_app.fetchall()}
            if app_cols:
                new_cols = [
                    ("latest_version", "VARCHAR(100) NOT NULL DEFAULT ''"),
                    ("is_outdated", "BOOLEAN NOT NULL DEFAULT 0"),
                    ("executable_path", "TEXT NOT NULL DEFAULT ''"),
                    ("display_icon", "TEXT NOT NULL DEFAULT ''"),
                    ("uninstall_string", "TEXT NOT NULL DEFAULT ''"),
                    ("quiet_uninstall_string", "TEXT NOT NULL DEFAULT ''"),
                    ("health_status", "VARCHAR(50) NOT NULL DEFAULT 'healthy'"),
                    ("health_notes", "TEXT NOT NULL DEFAULT ''"),
                    ("is_multiple_installation", "BOOLEAN NOT NULL DEFAULT 0"),
                    ("multiple_instance_group", "VARCHAR(100) NOT NULL DEFAULT ''"),
                    ("updated_at", "DATETIME NULL"),
                ]
                for col_name, col_def in new_cols:
                    if col_name not in app_cols:
                        conn.execute(text(f"ALTER TABLE application_inventory ADD COLUMN {col_name} {col_def}"))
                conn.commit()

            conn.execute(
                text(
                    "UPDATE scan_sessions SET status = 'cancelled' "
                    "WHERE status = 'running' OR status = 'pending'"
                )
            )
            conn.commit()
        except Exception as e:
            logger.warning("Could not complete table migration or scan reset: %s", e)
