"""Search — manual-only in v0.

Webclaw has no API access and no paid search backend. v0 emits a
`manual_required` artifact telling the caller to perform the search themselves
(typically by asking Gemini Deep Research via the council workflow) and paste
the result URLs back. Future iterations may add a local-rank search over
Webclaw's existing `runs/` artifacts.
"""
from __future__ import annotations

from webclaw.artifact import (
    Artifact,
    Confidence,
    ConfidenceLevel,
    FailureFlag,
    FailureMode,
    Operation,
    new_artifact,
    utcnow_iso,
)


def search(query: str, *, run_id: str = "ad-hoc") -> Artifact:
    art = new_artifact(Operation.SEARCH, query=query, run_id=run_id)
    art.failure_mode = FailureMode(
        flag=FailureFlag.MANUAL_REQUIRED,
        detail="v0 search is manual-only; use the council workflow to dispatch to Gemini Deep Research and paste URLs back",
    )
    art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["manual_required"])
    art.trace.notes.append(f"Manual search requested for query: {query!r}")
    art.trace.ended_at = utcnow_iso()
    return art
