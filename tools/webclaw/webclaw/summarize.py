"""Summarize — deterministic, focus-keyword-based extraction (no LLM call).

Webclaw is read-only and does not call any model. `summarize` returns the
sections of a fetched page that most strongly match the `focus` keywords,
producing a brief artifact the council can include verbatim. LLM-driven
summarization is the caller's job (typically ChatGPT in the council
workflow).
"""
from __future__ import annotations

import re

from webclaw.artifact import (
    Artifact,
    Confidence,
    ConfidenceLevel,
    Extracted,
    FailureFlag,
    FailureMode,
    Operation,
    Section,
    new_artifact,
    utcnow_iso,
)
from webclaw.http_fetch import fetch as http_fetch


def _tokenize(text: str) -> set[str]:
    return {t.lower() for t in re.findall(r"\b\w{3,}\b", text)}


def summarize(url: str, *, focus: str, run_id: str = "ad-hoc") -> Artifact:
    # Re-use the read pipeline; we keep the same artifact shape but bump
    # `operation` to summarize and replace `extracted.sections` with the
    # focus-ranked subset.
    base = http_fetch(url, run_id=run_id)
    if base.failure_mode.flag.value != "ok":
        # Pass the failed read straight through.
        base.operation = Operation.SUMMARIZE
        base.input.focus = focus
        return base

    focus_tokens = _tokenize(focus)
    scored: list[tuple[int, Section]] = []
    for sec in base.extracted.sections:
        haystack = _tokenize((sec.heading or "") + " " + sec.body)
        score = len(focus_tokens & haystack)
        if score > 0:
            scored.append((score, sec))

    art = new_artifact(Operation.SUMMARIZE, url=url, focus=focus, run_id=run_id)
    art.retrieval = base.retrieval
    art.page_status = base.page_status
    art.citations = base.citations
    art.trace.attempts = base.trace.attempts
    art.trace.notes.append(f"summarize focus tokens: {sorted(focus_tokens)}")

    if not scored:
        art.extracted = Extracted(
            text_markdown=base.extracted.text_markdown[:1000],
            word_count=base.extracted.word_count,
            sections=[],
            links_found=base.extracted.links_found[:50],
        )
        art.failure_mode = FailureMode(
            flag=FailureFlag.OK,
            detail="no sections matched focus; returned raw markdown head",
        )
        art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["zero focus matches"])
    else:
        scored.sort(key=lambda x: x[0], reverse=True)
        top = [s for _, s in scored[:5]]
        md = "\n\n".join(f"## {s.heading or 'section'}\n\n{s.body}" for s in top)
        art.extracted = Extracted(
            text_markdown=md,
            word_count=sum(len(re.findall(r"\b\w+\b", s.body)) for s in top),
            sections=top,
            links_found=base.extracted.links_found[:50],
        )
        art.failure_mode = FailureMode(flag=FailureFlag.OK)
        art.confidence = Confidence(
            level=ConfidenceLevel.MEDIUM,
            reasons=[
                f"{len(scored)} sections matched focus",
                f"top score {scored[0][0]}",
            ],
        )

    art.trace.ended_at = utcnow_iso()
    return art
