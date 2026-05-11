"""Ollama embedding client.

Posts to http://localhost:11434/api/embeddings with model `nomic-embed-text`.
nomic-embed-text emits 768-dim vectors.
"""
from __future__ import annotations

import httpx

OLLAMA_URL = "http://localhost:11434/api/embeddings"
MODEL = "nomic-embed-text"
VECTOR_DIM = 768


def embed(text: str, *, model: str = MODEL, url: str = OLLAMA_URL, timeout: float = 60.0) -> list[float]:
    """Return a single embedding vector for `text`."""
    if not text or not text.strip():
        raise ValueError("embed: empty text")
    with httpx.Client(timeout=timeout) as client:
        resp = client.post(url, json={"model": model, "prompt": text})
        resp.raise_for_status()
        data = resp.json()
    vec = data.get("embedding")
    if not vec:
        raise RuntimeError(f"Ollama returned no embedding: {data}")
    if len(vec) != VECTOR_DIM:
        raise RuntimeError(f"unexpected vector dim: got {len(vec)}, expected {VECTOR_DIM}")
    return vec


def health_check(url: str = OLLAMA_URL) -> None:
    """Raise if Ollama is unreachable or the model is not loaded."""
    try:
        embed("ping", url=url)
    except httpx.ConnectError as e:
        raise RuntimeError(
            f"Cannot reach Ollama at {url}. Start it with `ollama serve` and try again."
        ) from e
