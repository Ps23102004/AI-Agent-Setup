"""Playwright fetch — STUB for v0.

Playwright MCP delegation is a Claude-Code-side capability, not callable from a
plain Python venv. v0 leaves this as a stub that always returns
`manual_required` so the auto-select chain falls through to manual mode.

If Webclaw v1 ever drives Playwright directly (e.g., installing the Playwright
Python package locally), the implementation lands here.
"""
from __future__ import annotations

from webclaw.artifact import (
    Artifact,
    Confidence,
    ConfidenceLevel,
    FailureFlag,
    FailureMode,
    Operation,
    RetrievalMethod,
    TraceAttempt,
    new_artifact,
    utcnow_iso,
)


def fetch(url: str, *, run_id: str = "ad-hoc") -> Artifact:
    art = new_artifact(Operation.READ, url=url, run_id=run_id)
    art.retrieval.method = RetrievalMethod.PLAYWRIGHT
    art.retrieval.fallback_chain = [RetrievalMethod.PLAYWRIGHT]
    art.failure_mode = FailureMode(
        flag=FailureFlag.MANUAL_REQUIRED,
        detail="playwright path not implemented in v0; fall through to manual",
    )
    art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["playwright stub"])
    art.trace.attempts.append(
        TraceAttempt(
            method=RetrievalMethod.PLAYWRIGHT,
            started_at=utcnow_iso(),
            status="error",
            error="not_implemented_v0",
        )
    )
    art.trace.notes.append("Playwright MCP delegation is Claude-Code-side; CLI cannot invoke MCP directly.")
    art.trace.ended_at = utcnow_iso()
    return art
