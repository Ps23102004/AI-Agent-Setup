"""httpx-based read for static (or mostly-static) pages.

Respects robots.txt. GET only. No follow of links inside the document.
"""
from __future__ import annotations

import os
import time
from urllib.parse import urlparse
from urllib.robotparser import RobotFileParser

import httpx

from webclaw.artifact import (
    Artifact,
    Confidence,
    ConfidenceLevel,
    FailureFlag,
    FailureMode,
    Operation,
    PageStatus,
    RetrievalMethod,
    Section,
    TraceAttempt,
    new_artifact,
    utcnow_iso,
)
from webclaw.extract import extract
from webclaw.preflight import PreflightError, check_url

DEFAULT_TIMEOUT_S = float(os.environ.get("WEBCLAW_HTTPX_TIMEOUT_S", "20"))
DEFAULT_USER_AGENT = os.environ.get(
    "WEBCLAW_USER_AGENT",
    "Webclaw/0.0.0 (+local; +read-only)",
)
MAX_BYTES = int(os.environ.get("WEBCLAW_MAX_BYTES", str(2_000_000)))
RESPECT_ROBOTS = os.environ.get("WEBCLAW_RESPECT_ROBOTS", "true").lower() != "false"

UNPARSEABLE_THRESHOLD_WORDS = 50


def _robots_allows(url: str, user_agent: str) -> bool:
    if not RESPECT_ROBOTS:
        return True
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = RobotFileParser()
    rp.set_url(robots_url)
    try:
        # urllib's RobotFileParser reads synchronously; we wrap in httpx to share UA.
        with httpx.Client(timeout=10.0, headers={"User-Agent": user_agent}) as client:
            r = client.get(robots_url)
        if r.status_code >= 400:
            # No robots.txt or unreachable → permissive by convention.
            return True
        rp.parse(r.text.splitlines())
    except Exception:
        return True
    return rp.can_fetch(user_agent, url)


def _final_url(response: httpx.Response) -> str:
    if response.history:
        return str(response.url)
    return str(response.request.url)


def fetch(
    url: str,
    *,
    operation: Operation = Operation.READ,
    run_id: str = "ad-hoc",
) -> Artifact:
    """Fetch URL via httpx; return a fully-populated Artifact."""
    art = new_artifact(operation, url=url, run_id=run_id)

    # Pre-flight — halt on any failure.
    try:
        check_url(url)
    except PreflightError as e:
        art.retrieval.method = None
        art.retrieval.fallback_chain = []
        art.failure_mode = FailureMode(flag=FailureFlag(e.flag), detail=str(e))
        art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=[str(e)])
        art.trace.ended_at = utcnow_iso()
        art.trace.notes.append(f"preflight refused: {e}")
        return art

    # robots.txt
    if not _robots_allows(url, DEFAULT_USER_AGENT):
        art.retrieval.method = RetrievalMethod.HTTPX
        art.retrieval.fallback_chain = [RetrievalMethod.HTTPX]
        art.failure_mode = FailureMode(
            flag=FailureFlag.REFUSED_ROBOTS,
            detail="robots.txt disallows fetch",
        )
        art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["robots refused"])
        art.trace.attempts.append(
            TraceAttempt(
                method=RetrievalMethod.HTTPX,
                started_at=utcnow_iso(),
                status="error",
                error="robots refused",
            )
        )
        art.trace.ended_at = utcnow_iso()
        return art

    # Real fetch.
    art.retrieval.method = RetrievalMethod.HTTPX
    art.retrieval.fallback_chain = [RetrievalMethod.HTTPX]
    attempt_start = utcnow_iso()
    t0 = time.monotonic()
    try:
        with httpx.Client(
            timeout=DEFAULT_TIMEOUT_S,
            headers={"User-Agent": DEFAULT_USER_AGENT},
            follow_redirects=True,
        ) as client:
            response = client.get(url)
        elapsed_ms = int((time.monotonic() - t0) * 1000)
        art.retrieval.duration_ms = elapsed_ms

        body = response.content[:MAX_BYTES]
        content_type = response.headers.get("content-type")

        art.page_status = PageStatus(
            http_status=response.status_code,
            final_url=_final_url(response),
            content_type=content_type,
            is_authenticated_route=_looks_auth(response),
        )

        if response.status_code == 429:
            art.failure_mode = FailureMode(
                flag=FailureFlag.RATE_LIMITED, detail="HTTP 429"
            )
            art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["rate limited"])
            art.trace.attempts.append(
                TraceAttempt(
                    method=RetrievalMethod.HTTPX,
                    started_at=attempt_start,
                    status="error",
                    http_status=429,
                    bytes=len(body),
                    error="rate_limited",
                )
            )
            art.trace.ended_at = utcnow_iso()
            return art

        if response.status_code >= 400:
            flag = FailureFlag.AUTH_REQUIRED if response.status_code in (401, 403) else FailureFlag.NETWORK
            art.failure_mode = FailureMode(flag=flag, detail=f"HTTP {response.status_code}")
            art.confidence = Confidence(
                level=ConfidenceLevel.LOW,
                reasons=[f"http {response.status_code}"],
            )
            art.trace.attempts.append(
                TraceAttempt(
                    method=RetrievalMethod.HTTPX,
                    started_at=attempt_start,
                    status="error",
                    http_status=response.status_code,
                    bytes=len(body),
                    error=f"http_{response.status_code}",
                )
            )
            art.trace.ended_at = utcnow_iso()
            return art

        # Parse + extract.
        try:
            extracted, citation = extract(body.decode("utf-8", errors="replace"), url)
        except Exception as e:
            art.failure_mode = FailureMode(
                flag=FailureFlag.UNPARSEABLE, detail=f"extract: {type(e).__name__}: {e}"
            )
            art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["extract failed"])
            art.trace.attempts.append(
                TraceAttempt(
                    method=RetrievalMethod.HTTPX,
                    started_at=attempt_start,
                    status="error",
                    http_status=response.status_code,
                    bytes=len(body),
                    error=f"extract_{type(e).__name__}",
                )
            )
            art.trace.ended_at = utcnow_iso()
            return art

        art.extracted = extracted
        art.citations = [citation]

        if extracted.word_count < UNPARSEABLE_THRESHOLD_WORDS:
            art.failure_mode = FailureMode(
                flag=FailureFlag.UNPARSEABLE,
                detail=f"only {extracted.word_count} words extracted (threshold {UNPARSEABLE_THRESHOLD_WORDS})",
            )
            art.confidence = Confidence(
                level=ConfidenceLevel.LOW,
                reasons=["too few words for evidence-grade artifact"],
            )
        else:
            art.failure_mode = FailureMode(flag=FailureFlag.OK)
            level = ConfidenceLevel.HIGH if extracted.word_count > 300 else ConfidenceLevel.MEDIUM
            art.confidence = Confidence(
                level=level,
                reasons=[
                    f"{extracted.word_count} words extracted",
                    f"{len(extracted.sections)} sections parsed",
                ],
            )

        art.trace.attempts.append(
            TraceAttempt(
                method=RetrievalMethod.HTTPX,
                started_at=attempt_start,
                status="ok",
                http_status=response.status_code,
                bytes=len(body),
            )
        )
        art.trace.ended_at = utcnow_iso()
        return art

    except httpx.TimeoutException as e:
        art.failure_mode = FailureMode(flag=FailureFlag.TIMEOUT, detail=str(e))
        art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["timeout"])
        art.trace.attempts.append(
            TraceAttempt(
                method=RetrievalMethod.HTTPX,
                started_at=attempt_start,
                status="error",
                error=f"timeout: {e}",
            )
        )
        art.trace.ended_at = utcnow_iso()
        return art
    except httpx.HTTPError as e:
        art.failure_mode = FailureMode(flag=FailureFlag.NETWORK, detail=str(e))
        art.confidence = Confidence(level=ConfidenceLevel.LOW, reasons=["network"])
        art.trace.attempts.append(
            TraceAttempt(
                method=RetrievalMethod.HTTPX,
                started_at=attempt_start,
                status="error",
                error=f"network: {e}",
            )
        )
        art.trace.ended_at = utcnow_iso()
        return art


def _looks_auth(response: httpx.Response) -> bool:
    """Best-effort detection of an auth-walled page."""
    final = str(response.url).lower()
    if any(s in final for s in ("/login", "/signin", "/sign-in", "/auth/")):
        return True
    if response.status_code in (401, 403):
        return True
    return False
