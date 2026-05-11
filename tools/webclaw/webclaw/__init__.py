"""Webclaw — read-only web evidence layer (v0).

Phase 5d / Layer A. Approved by AI Council run
20260511-012842--next-layer-decision with six binding conditions
(read-only, no-APIs, manual-fallback-first-class, no-Helix, artifact
contract, post-v0 checkpoint). Full plan at
~/AI-Brain/Obsidian-Vault/AI Setup/14 - Webclaw Plan.md
"""

__version__ = "0.0.0"

from webclaw.artifact import (
    Artifact,
    Confidence,
    FailureFlag,
    RetrievalMethod,
    new_artifact,
)

__all__ = [
    "Artifact",
    "Confidence",
    "FailureFlag",
    "RetrievalMethod",
    "new_artifact",
    "__version__",
]
