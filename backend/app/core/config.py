"""FileMind Core Configuration Module."""


from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings validated by Pydantic."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

    # Application Information
    APP_NAME: str = "FileMind Backend"
    APP_VERSION: str = "0.1.0"
    APP_ENV: str = "development"
    DEBUG: bool = True

    # Host & Port - STRICTLY 127.0.0.1 for local desktop security
    HOST: str = "127.0.0.1"
    PORT: int = 8000

    # Local Desktop IPC Authentication Token
    # During dev, defaults to a local dev token; in production desktop, Tauri generates
    # an ephemeral token per session and injects it into the backend process environment.
    AUTH_TOKEN: str = Field(
        default="filemind-dev-local-token-secure-2026",
        validation_alias="FILEMIND_AUTH_TOKEN",
    )

    # Allowed Origins (CORS) - Strictly restricted, no wildcards
    ALLOWED_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "tauri://localhost",
        "http://tauri.localhost",
    ]

    # Database
    DATABASE_URL: str = "sqlite:///./filemind.db"


settings = Settings()
