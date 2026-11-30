"""Optional local Ollama integration for classifying ambiguous files (Component Ollama).

Strictly optional: queries local Ollama (e.g. llama3.2:1b) only when deterministic rules and
semantic embeddings flag a file as ambiguous. Gracefully falls back if Ollama is not running.
"""

import logging
import socket
from typing import Any

import httpx
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)

OLLAMA_BASE_URL = "http://127.0.0.1:11434"
DEFAULT_OLLAMA_MODEL = "llama3.2:1b"


def _is_ollama_port_open(host: str = "127.0.0.1", port: int = 11434) -> bool:
    """Instant non-blocking probe to avoid blocking event loop when Ollama is offline."""
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.setblocking(False)
    try:
        err = s.connect_ex((host, port))
        return err == 0
    except Exception:
        return False
    finally:
        s.close()


class OllamaCategorizationResponse(BaseModel):
    """Validated structured output from Ollama."""

    suggested_category: str = Field(
        ..., description="Suggested folder name like Documents, Work, Archive"
    )
    reason: str = Field(..., description="Brief rationale for the suggestion")
    confidence: str = Field("Medium", description="High, Medium, or Low")


class OllamaService:
    """Manages local Ollama health checks and structured classification for ambiguous items."""

    def __init__(
        self, base_url: str = OLLAMA_BASE_URL, default_model: str = DEFAULT_OLLAMA_MODEL
    ) -> None:
        self.base_url = base_url
        self.default_model = default_model
        self.enabled: bool = True

    async def check_health(self) -> dict[str, Any]:
        """Checks if local Ollama daemon is active and queries installed models."""
        if not self.enabled:
            return {"available": False, "reason": "Ollama integration disabled by configuration"}

        if not _is_ollama_port_open("127.0.0.1", 11434):
            return {"available": False, "reason": "Ollama service offline at 127.0.0.1:11434"}

        # Fast connection probe to avoid hanging when service is offline
        try:
            async with httpx.AsyncClient(timeout=0.5) as client:
                res = await client.get(f"{self.base_url}/api/tags")
                if res.status_code == 200:
                    data = res.json()
                    models = [m.get("name") for m in data.get("models", [])]
                    has_target = any(self.default_model in m for m in models)
                    return {
                        "available": True,
                        "models": models,
                        "has_default_model": has_target,
                        "default_model": self.default_model,
                    }
        except Exception as e:
            return {
                "available": False,
                "reason": f"Ollama service offline at {self.base_url} ({e})",
            }
        return {"available": False, "reason": "Ollama service returned non-200 status"}

    async def analyze_ambiguous_file(
        self,
        raw_name: str,
        extension: str,
        size_bytes: int,
    ) -> OllamaCategorizationResponse | None:
        """Sends sanitized file metadata to Ollama for disambiguation."""
        if not self.enabled:
            return None

        health = await self.check_health()
        if not health.get("available"):
            return None

        prompt = (
            f"You are a local file manager assistant. Categorize this file based on its filename and extension:\n"
            f"Filename: '{raw_name}'\n"
            f"Extension: '{extension}'\n"
            f"Size: {size_bytes} bytes\n\n"
            "Respond in JSON format with fields:\n"
            "- suggested_category (one word like Work, Personal, Development, Media, Archives, Other)\n"
            "- reason (one concise sentence)\n"
            "- confidence (High, Medium, or Low)\n"
        )

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                req_body = {
                    "model": self.default_model,
                    "prompt": prompt,
                    "format": "json",
                    "stream": False,
                }
                res = await client.post(f"{self.base_url}/api/generate", json=req_body)
                if res.status_code == 200:
                    res_json = res.json()
                    response_text = res_json.get("response", "{}")
                    parsed = OllamaCategorizationResponse.model_validate_json(response_text)
                    return parsed
        except Exception as exc:
            logger.debug("Ollama disambiguation skipped: %s", exc)
            return None
        return None


ollama_service = OllamaService()
