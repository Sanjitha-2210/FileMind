"""FileMind Request Security & Authentication."""

from fastapi import Header, HTTPException, status

from app.core.config import settings

AUTH_HEADER_NAME = "X-FileMind-Auth-Token"


async def verify_auth_token(
    x_filemind_auth_token: str | None = Header(
        default=None,
        alias=AUTH_HEADER_NAME,
        description="Local desktop session token",
    ),
) -> str:
    """Verifies that the request originates from the authenticated local desktop app.

    Rejects requests without the valid token to prevent unauthorized local processes
    or browser tabs from querying the FileMind API.
    """
    if not x_filemind_auth_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token header missing.",
            headers={"WWW-Authenticate": AUTH_HEADER_NAME},
        )

    if x_filemind_auth_token != settings.AUTH_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid authentication token.",
        )

    return x_filemind_auth_token
