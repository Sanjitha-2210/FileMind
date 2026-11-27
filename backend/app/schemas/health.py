"""Pydantic schemas for health and system status."""

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Health check payload."""

    status: str = Field(..., description="Service status ('ok' or 'degraded')")
    app_name: str = Field(..., description="Application name")
    version: str = Field(..., description="Backend version")
    environment: str = Field(..., description="Execution environment")
    python_version: str = Field(..., description="Active Python runtime version")
    database_connected: bool = Field(..., description="Status of SQLite connection")
    timestamp: str = Field(..., description="ISO 8601 server timestamp")


class SystemInfoResponse(BaseModel):
    """System information payload (read-only)."""

    platform: str = Field(..., description="Operating system platform")
    machine: str = Field(..., description="Machine architecture")
    read_only_mode: bool = Field(default=True, description="Enforced read-only safety mode")
    cloud_connected: bool = Field(default=False, description="Cloud telemetry/AI connection status")
