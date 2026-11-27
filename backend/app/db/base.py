"""SQLAlchemy Base Model definition."""

from app.db.session import Base

# Export Base so future entity models can register with Alembic/metadata cleanly
__all__ = ["Base"]
