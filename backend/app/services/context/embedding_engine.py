"""Local Semantic Embedding Engine for FileMind Context Analysis (Component C).

Uses all-MiniLM-L6-v2 (384-dimensional embeddings) with local execution, in-memory/DB caching,
and deterministic n-gram vector fallback if PyTorch / SentenceTransformers is uninstalled or offline.
"""

import hashlib
import logging
import math
import os
from collections.abc import Sequence
from pathlib import Path

logger = logging.getLogger(__name__)

# Default model identifier
MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIM = 384


class SemanticEmbeddingEngine:
    """Provides local 384-dim semantic embeddings with caching and graceful offline fallback."""

    def __init__(self, cache_dir: str | Path | None = None) -> None:
        self.cache_dir = Path(
            cache_dir or Path(os.environ.get("LOCALAPPDATA", ".")) / "FileMind" / "models"
        )
        self._model = None
        self._is_available: bool = False
        self._init_error: str | None = None
        self._memory_cache: dict[str, list[float]] = {}

        self._try_load_model()

    def _try_load_model(self) -> None:
        """Attempts to load sentence-transformers with local model caching."""
        try:
            from sentence_transformers import SentenceTransformer  # type: ignore

            self.cache_dir.mkdir(parents=True, exist_ok=True)
            # Load model onto CPU (safe for 8GB RAM laptops)
            self._model = SentenceTransformer(
                MODEL_NAME,
                cache_folder=str(self.cache_dir),
                device="cpu",
            )
            self._is_available = True
            self._init_error = None
            logger.info("Loaded %s successfully from %s", MODEL_NAME, self.cache_dir)
        except Exception as exc:
            self._is_available = False
            self._init_error = str(exc)
            logger.warning(
                "SentenceTransformer unavailable (%s). Using deterministic semantic projection fallback.",
                exc,
            )

    @property
    def is_available(self) -> bool:
        """Returns True if the local all-MiniLM-L6-v2 model is loaded and ready."""
        return self._is_available

    @property
    def status(self) -> dict[str, str | bool | int]:
        """Provides operational diagnostics and availability status."""
        return {
            "model_name": MODEL_NAME,
            "dimension": EMBEDDING_DIM,
            "is_available": self._is_available,
            "error_status": self._init_error or "none",
            "cache_dir": str(self.cache_dir),
            "cached_vectors_count": len(self._memory_cache),
        }

    def _make_cache_key(self, text: str) -> str:
        """Computes a stable hash key for a normalized text string."""
        norm = text.strip().lower()
        return hashlib.sha256(f"{MODEL_NAME}:{norm}".encode()).hexdigest()

    def _fallback_embed(self, text: str) -> list[float]:
        """Deterministic 384-dimensional n-gram semantic projection fallback.

        Guarantees that similar strings, prefixes, and tokens yield high cosine similarity
        even if torch/sentence-transformers are missing or offline.
        """
        vec = [0.0] * EMBEDDING_DIM
        norm = text.strip().lower()
        if not norm:
            return vec

        # Substring n-grams (2-grams, 3-grams, and full words)
        tokens = norm.split()
        ngrams: list[str] = list(tokens)
        for t in tokens:
            for n in (2, 3, 4):
                if len(t) >= n:
                    ngrams.extend([t[i : i + n] for i in range(len(t) - n + 1)])

        for item in ngrams:
            # Deterministic hash to map into 384 dimensions
            h = int(hashlib.md5(item.encode("utf-8")).hexdigest(), 16)
            idx = h % EMBEDDING_DIM
            sign = 1.0 if ((h >> 9) & 1) else -1.0
            weight = math.log(1.0 + len(item))
            vec[idx] += sign * weight

        # L2 Normalize
        norm_val = math.sqrt(sum(x * x for x in vec))
        if norm_val > 1e-9:
            vec = [x / norm_val for x in vec]
        return vec

    def embed_text(self, text: str) -> list[float]:
        """Generates a 384-dimensional embedding for a single text string."""
        key = self._make_cache_key(text)
        if key in self._memory_cache:
            return self._memory_cache[key]

        if self._is_available and self._model is not None:
            try:
                emb = self._model.encode(text, normalize_embeddings=True)
                vec = [float(x) for x in emb.tolist()]
                self._memory_cache[key] = vec
                return vec
            except Exception as e:
                logger.warning("Error during model inference: %s. Using fallback.", e)

        vec = self._fallback_embed(text)
        self._memory_cache[key] = vec
        return vec

    def embed_batch(self, texts: Sequence[str]) -> list[list[float]]:
        """Batch embedding with cache resolution to prevent redundant inference."""
        results: list[list[float] | None] = [None] * len(texts)
        missing_indices: list[int] = []
        missing_texts: list[str] = []

        for i, t in enumerate(texts):
            key = self._make_cache_key(t)
            if key in self._memory_cache:
                results[i] = self._memory_cache[key]
            else:
                missing_indices.append(i)
                missing_texts.append(t)

        if missing_texts:
            if self._is_available and self._model is not None:
                try:
                    embs = self._model.encode(
                        missing_texts, normalize_embeddings=True, batch_size=32
                    )
                    for idx, emb in zip(missing_indices, embs):
                        vec = [float(x) for x in emb.tolist()]
                        k = self._make_cache_key(texts[idx])
                        self._memory_cache[k] = vec
                        results[idx] = vec
                except Exception as e:
                    logger.warning("Batch inference error: %s. Using fallback.", e)
                    for idx in missing_indices:
                        vec = self._fallback_embed(texts[idx])
                        k = self._make_cache_key(texts[idx])
                        self._memory_cache[k] = vec
                        results[idx] = vec
            else:
                for idx in missing_indices:
                    vec = self._fallback_embed(texts[idx])
                    k = self._make_cache_key(texts[idx])
                    self._memory_cache[k] = vec
                    results[idx] = vec

        return [r for r in results if r is not None]


embedding_engine = SemanticEmbeddingEngine()
