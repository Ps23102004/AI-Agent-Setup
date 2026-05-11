"""Webclaw artifact + trace schema (v0).

Mirrors AI Setup/14 - Webclaw Plan.md § Artifact contract verbatim.
Schema version 1; bumping it requires a council run.
"""
from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Optional
from uuid import uuid4

from pydantic import BaseModel, Field

SCHEMA_VERSION = 1


def utcnow_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


class RetrievalMethod(str, Enum):
    HTTPX = "httpx"
    PLAYWRIGHT = "playwright"
    MANUAL = "manual"


class FailureFlag(str, Enum):
    OK = "ok"
    RATE_LIMITED = "rate_limited"
    CAPTCHA = "captcha"
    AUTH_REQUIRED = "auth_required"
    UNPARSEABLE = "unparseable"
    TIMEOUT = "timeout"
    REFUSED_ROBOTS = "refused_robots"
    NETWORK = "network"
    MANUAL_REQUIRED = "manual_required"


class Operation(str, Enum):
    READ = "read"
    SEARCH = "search"
    SUMMARIZE = "summarize"


class ConfidenceLevel(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class TraceAttempt(BaseModel):
    method: RetrievalMethod
    started_at: str
    status: str  # "ok" | "error"
    http_status: Optional[int] = None
    bytes: Optional[int] = None
    page_load_ms: Optional[int] = None
    error: Optional[str] = None
    detail: Optional[str] = None  # for manual attempts


class Trace(BaseModel):
    schema_version: int = SCHEMA_VERSION
    artifact_id: str
    started_at: str
    ended_at: Optional[str] = None
    attempts: list[TraceAttempt] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class Input(BaseModel):
    url: Optional[str] = None
    query: Optional[str] = None
    focus: Optional[str] = None


class Retrieval(BaseModel):
    method: Optional[RetrievalMethod] = None
    fallback_chain: list[RetrievalMethod] = Field(default_factory=list)
    attempted_at: str
    duration_ms: Optional[int] = None


class PageStatus(BaseModel):
    http_status: Optional[int] = None
    final_url: Optional[str] = None
    content_type: Optional[str] = None
    is_authenticated_route: bool = False


class Section(BaseModel):
    heading: Optional[str] = None
    body: str


class Extracted(BaseModel):
    text_markdown: str = ""
    word_count: int = 0
    sections: list[Section] = Field(default_factory=list)
    links_found: list[str] = Field(default_factory=list)


class Citation(BaseModel):
    source_url: str
    fetched_at: str
    publisher: Optional[str] = None
    title: Optional[str] = None
    excerpt: str  # <=200 words, verbatim from the page


class Confidence(BaseModel):
    level: ConfidenceLevel
    reasons: list[str] = Field(default_factory=list)


class FailureMode(BaseModel):
    flag: FailureFlag = FailureFlag.OK
    detail: Optional[str] = None


class Provenance(BaseModel):
    webclaw_version: str
    run_id: str = "ad-hoc"


class Artifact(BaseModel):
    artifact_id: str
    operation: Operation
    input: Input
    retrieval: Retrieval
    page_status: PageStatus = Field(default_factory=PageStatus)
    extracted: Extracted = Field(default_factory=Extracted)
    citations: list[Citation] = Field(default_factory=list)
    confidence: Confidence
    failure_mode: FailureMode = Field(default_factory=FailureMode)
    trace: Trace
    provenance: Provenance

    def to_json(self, indent: int = 2) -> str:
        return self.model_dump_json(indent=indent)


def new_artifact(
    operation: Operation,
    *,
    url: Optional[str] = None,
    query: Optional[str] = None,
    focus: Optional[str] = None,
    run_id: str = "ad-hoc",
    webclaw_version: str = "0.0.0",
) -> Artifact:
    """Construct a skeleton artifact with timestamps + empty trace."""
    aid = str(uuid4())
    now = utcnow_iso()
    return Artifact(
        artifact_id=aid,
        operation=operation,
        input=Input(url=url, query=query, focus=focus),
        retrieval=Retrieval(attempted_at=now),
        confidence=Confidence(level=ConfidenceLevel.LOW, reasons=["pending"]),
        trace=Trace(artifact_id=aid, started_at=now),
        provenance=Provenance(webclaw_version=webclaw_version, run_id=run_id),
    )
