"""Trace artifact builder + writer for Autobrowse v0.1.

Schema: autobrowse-v0-trace.0 (see ../trace-schema.md and Plan 18).
Stdlib only.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from . import TRACE_SCHEMA_VERSION


REQUIRED_TOP_LEVEL_KEYS = (
    "schema_version",
    "run_id",
    "intent",
    "url",
    "action",
    "target",
    "value",
    "risk_level",
    "approval_state",
    "approval_source",
    "preflight",
    "execution",
    "failure_mode",
    "evidence",
    "timestamps",
    "notes",
)
REQUIRED_PREFLIGHT_KEYS = (
    "webclaw_artifact_path",
    "webclaw_failure_flag",
    "denylist_checks_passed",
    "classifier_rules_fired",
)
REQUIRED_EXECUTION_KEYS = (
    "executed",
    "before_snapshot",
    "after_snapshot",
    "selector_resolved_at_execute",
    "playwright_tool_used",
    "duration_ms",
)
REQUIRED_EVIDENCE_KEYS = (
    "before_text_first_400",
    "after_text_first_400",
    "redactions_applied",
)
REQUIRED_TIMESTAMP_KEYS = (
    "intent_received",
    "preflight_complete",
    "approval_requested",
    "approval_received",
    "action_executed",
    "trace_written",
)
ALLOWED_FAILURE_MODES = (
    "ok",
    "refused_forbidden_surface",
    "refused_high_risk",
    "helix_token",
    "secret_pattern",
    "auth_required",
    "captcha",
    "selector_drift",
    "staging_failed",
    "network",
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def slugify(text: str, max_len: int = 40) -> str:
    text = (text or "").strip().lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    text = re.sub(r"-+", "-", text).strip("-")
    return text[:max_len] or "untitled"


def make_run_id(intent: str, when: Optional[datetime] = None) -> str:
    when = when or datetime.now(timezone.utc)
    iso = when.strftime("%Y-%m-%dT%H-%M-%SZ")
    return f"{iso}--{slugify(intent)}"


@dataclass
class TraceBuilder:
    run_id: str
    intent: str
    url: str
    action: str
    target: str
    value: Optional[str]

    risk_level: str = "low"
    approval_state: str = "refused"
    approval_source: str = ""

    preflight: dict[str, Any] = field(
        default_factory=lambda: {
            "webclaw_artifact_path": None,
            "webclaw_failure_flag": "ok",
            "denylist_checks_passed": True,
            "classifier_rules_fired": [],
        }
    )
    execution: dict[str, Any] = field(
        default_factory=lambda: {
            "executed": False,
            "before_snapshot": None,
            "after_snapshot": None,
            "selector_resolved_at_execute": False,
            "playwright_tool_used": None,
            "duration_ms": None,
        }
    )
    failure_mode: str = "ok"
    evidence: dict[str, Any] = field(
        default_factory=lambda: {
            "before_text_first_400": None,
            "after_text_first_400": None,
            "redactions_applied": [],
        }
    )
    timestamps: dict[str, Any] = field(default_factory=dict)
    notes: str = ""

    def __post_init__(self) -> None:
        now = utc_now_iso()
        self.timestamps = {
            "intent_received": self.timestamps.get("intent_received") or now,
            "preflight_complete": None,
            "approval_requested": None,
            "approval_received": None,
            "action_executed": None,
            "trace_written": None,
        }

    def to_dict(self) -> dict[str, Any]:
        return {
            "schema_version": TRACE_SCHEMA_VERSION,
            "run_id": self.run_id,
            "intent": self.intent,
            "url": self.url,
            "action": self.action,
            "target": self.target,
            "value": self.value,
            "risk_level": self.risk_level,
            "approval_state": self.approval_state,
            "approval_source": self.approval_source,
            "preflight": dict(self.preflight),
            "execution": dict(self.execution),
            "failure_mode": self.failure_mode,
            "evidence": dict(self.evidence),
            "timestamps": dict(self.timestamps),
            "notes": self.notes,
        }


def validate(trace: dict[str, Any]) -> list[str]:
    """Return a list of schema validation errors. Empty list = valid."""
    errors: list[str] = []
    if trace.get("schema_version") != TRACE_SCHEMA_VERSION:
        errors.append(f"schema_version != {TRACE_SCHEMA_VERSION}")
    for k in REQUIRED_TOP_LEVEL_KEYS:
        if k not in trace:
            errors.append(f"missing top-level key: {k}")
    preflight = trace.get("preflight") or {}
    for k in REQUIRED_PREFLIGHT_KEYS:
        if k not in preflight:
            errors.append(f"missing preflight.{k}")
    execution = trace.get("execution") or {}
    for k in REQUIRED_EXECUTION_KEYS:
        if k not in execution:
            errors.append(f"missing execution.{k}")
    evidence = trace.get("evidence") or {}
    for k in REQUIRED_EVIDENCE_KEYS:
        if k not in evidence:
            errors.append(f"missing evidence.{k}")
    timestamps = trace.get("timestamps") or {}
    for k in REQUIRED_TIMESTAMP_KEYS:
        if k not in timestamps:
            errors.append(f"missing timestamps.{k}")
    if trace.get("failure_mode") not in ALLOWED_FAILURE_MODES:
        errors.append(f"failure_mode '{trace.get('failure_mode')}' not in allowed enum")
    return errors


def write_trace(builder: TraceBuilder, trace_dir: Path, append_to_index: bool = True) -> Path:
    """Write trace.json + return the path.

    Always writes — including for refusals and aborts. Caller is responsible for
    populating before/after snapshots separately if execution happened.
    """
    builder.timestamps["trace_written"] = utc_now_iso()
    trace = builder.to_dict()
    errors = validate(trace)
    if errors:
        raise ValueError(f"Refusing to write malformed trace: {errors}")

    run_dir = Path(trace_dir).expanduser() / builder.run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    trace_path = run_dir / "trace.json"
    trace_path.write_text(json.dumps(trace, indent=2), encoding="utf-8")

    if append_to_index:
        _append_to_index(Path(trace_dir).expanduser(), builder)

    return trace_path


def _append_to_index(trace_dir: Path, builder: TraceBuilder) -> None:
    index_path = trace_dir / "INDEX.md"
    line = (
        f"| {builder.timestamps['trace_written']} "
        f"| {builder.run_id} "
        f"| {builder.action} "
        f"| {builder.approval_state} "
        f"| {builder.failure_mode} "
        f"| {builder.intent[:80]} |\n"
    )
    if not index_path.exists():
        index_path.write_text(
            "# Autobrowse runs index\n\n"
            "Append-only log. Newest at the bottom (or grep by run_id).\n\n"
            "| trace_written | run_id | action | approval_state | failure_mode | intent |\n"
            "| --- | --- | --- | --- | --- | --- |\n",
            encoding="utf-8",
        )
    with index_path.open("a", encoding="utf-8") as f:
        f.write(line)


def write_text_snapshot(trace_dir: Path, run_id: str, name: str, content: str) -> Path:
    """Save a snapshot (before.html / after.html) into the run folder."""
    run_dir = Path(trace_dir).expanduser() / run_id
    run_dir.mkdir(parents=True, exist_ok=True)
    snap_path = run_dir / name
    snap_path.write_text(content, encoding="utf-8")
    return snap_path


def load_trace(path: Path) -> dict[str, Any]:
    """Load a trace.json file and return the parsed dict.

    Raises FileNotFoundError if missing, ValueError if not parseable, or if the
    schema_version is not the v0 enum we support.
    """
    path = Path(path).expanduser()
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"trace not found: {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, ValueError) as exc:
        raise ValueError(f"trace at {path} is not valid JSON: {exc}") from exc
    if not isinstance(data, dict):
        raise ValueError(f"trace at {path} is not a JSON object")
    if data.get("schema_version") != TRACE_SCHEMA_VERSION:
        raise ValueError(
            f"trace at {path} has schema_version={data.get('schema_version')!r}, "
            f"expected {TRACE_SCHEMA_VERSION!r}"
        )
    return data


def atomic_write_trace(path: Path, trace: dict[str, Any]) -> None:
    """Write the trace dict to disk atomically (tmp file → os.replace).

    Validates the trace shape first; refuses to write malformed traces.
    """
    import os
    import tempfile

    errors = validate(trace)
    if errors:
        raise ValueError(f"refusing to write malformed trace: {errors}")

    path = Path(path).expanduser()
    path.parent.mkdir(parents=True, exist_ok=True)
    # Write to a sibling tmp file in the same directory so os.replace stays
    # within one filesystem.
    fd, tmp_path = tempfile.mkstemp(prefix=".trace-", suffix=".json.tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(trace, f, indent=2)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, path)
    except Exception:
        try:
            os.unlink(tmp_path)
        except OSError:
            pass
        raise


def append_index_row(trace_dir: Path, trace: dict[str, Any], marker: str = "") -> None:
    """Append a row to INDEX.md describing the trace's current state.

    Used by both fresh writes and --record-result updates. The `marker` field
    becomes a suffix on the intent column (e.g. "[updated 2026-...]") so the
    audit log preserves history rather than overwriting earlier rows.
    """
    index_path = Path(trace_dir).expanduser() / "INDEX.md"
    if not index_path.exists():
        index_path.write_text(
            "# Autobrowse runs index\n\n"
            "Append-only log. Newest at the bottom (or grep by run_id).\n\n"
            "| trace_written | run_id | action | approval_state | failure_mode | intent |\n"
            "| --- | --- | --- | --- | --- | --- |\n",
            encoding="utf-8",
        )
    timestamps = trace.get("timestamps", {})
    intent = (trace.get("intent") or "")[:80]
    if marker:
        intent = f"{intent} {marker}"
    line = (
        f"| {timestamps.get('trace_written') or utc_now_iso()} "
        f"| {trace.get('run_id', '')} "
        f"| {trace.get('action', '')} "
        f"| {trace.get('approval_state', '')} "
        f"| {trace.get('failure_mode', '')} "
        f"| {intent} |\n"
    )
    with index_path.open("a", encoding="utf-8") as f:
        f.write(line)
