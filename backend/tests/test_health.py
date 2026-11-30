"""Unit tests for the health check and authentication security."""

from fastapi import status
from fastapi.testclient import TestClient


def test_root_endpoint(client: TestClient) -> None:
    """Verifies the root endpoint responds."""
    response = client.get("/")
    assert response.status_code == status.HTTP_200_OK
    assert "FileMind" in response.json()["message"]


def test_health_check_unauthenticated(client: TestClient) -> None:
    """Verifies that accessing health check without auth header is rejected."""
    response = client.get("/api/v1/health")
    assert response.status_code == status.HTTP_401_UNAUTHORIZED


def test_health_check_invalid_token(client: TestClient) -> None:
    """Verifies that invalid auth token returns 403 Forbidden."""
    headers = {"X-FileMind-Auth-Token": "invalid-token-value"}
    response = client.get("/api/v1/health", headers=headers)
    assert response.status_code == status.HTTP_403_FORBIDDEN


def test_health_check_authenticated(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Verifies that valid auth header successfully retrieves health status."""
    response = client.get("/api/v1/health", headers=auth_headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["status"] == "ok"
    assert data["app_name"] == "FileMind Backend"
    assert data["database_connected"] is True
    assert "python_version" in data


def test_system_info_authenticated(client: TestClient, auth_headers: dict[str, str]) -> None:
    """Verifies the system info endpoint returns safety flags."""
    response = client.get("/api/v1/system/info", headers=auth_headers)
    assert response.status_code == status.HTTP_200_OK
    data = response.json()
    assert data["read_only_mode"] is False
    assert data["cloud_connected"] is False
    assert "platform" in data
