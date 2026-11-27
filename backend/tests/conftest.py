"""Pytest fixtures for FileMind backend tests."""

from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.main import app


@pytest.fixture
def auth_headers() -> dict[str, str]:
    """Returns valid authentication headers."""
    return {"X-FileMind-Auth-Token": settings.AUTH_TOKEN}


@pytest.fixture
def client() -> Generator[TestClient]:
    """Provides a TestClient instance."""
    with TestClient(app) as test_client:
        yield test_client
