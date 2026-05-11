#!/usr/bin/env python3
"""Smoke tests for the Autobrowse v0.1 trace builder + writer.

Validates schema-conformance, write/read roundtrip, and INDEX.md append.
Stdlib only. Uses a temp directory so production runs/ is untouched.

    python3 ~/AI-Agent-Setup/tools/autobrowse/tests/smoke-trace.py
"""

from __future__ import annotations

import json
import sys
import tempfile
from pathlib import Path

# Bootstrap path
HERE = Path(__file__).resolve().parent
PKG_ROOT = HERE.parent
if str(PKG_ROOT) not in sys.path:
    sys.path.insert(0, str(PKG_ROOT))

from autobrowse import TRACE_SCHEMA_VERSION  # noqa: E402
from autobrowse import trace as trace_mod  # noqa: E402


PASS = "PASS"
FAIL = "FAIL"


def expect(condition: bool, label: str) -> int:
    print(f"  [{PASS if condition else FAIL}] {label}", flush=True)
    return 0 if condition else 1


def case_builder_to_dict_validates() -> int:
    print("\n--- case: builder.to_dict() passes schema validation ---", flush=True)
    b = trace_mod.TraceBuilder(
        run_id=trace_mod.make_run_id("smoke test trace"),
        intent="smoke test trace",
        url="https://example.com",
        action="click",
        target="button 'Close'",
        value=None,
    )
    d = b.to_dict()
    errs = trace_mod.validate(d)
    fails = 0
    fails += expect(d["schema_version"] == TRACE_SCHEMA_VERSION, "schema_version present")
    fails += expect(not errs, f"validation errors: {errs}")
    fails += expect(set(d["timestamps"].keys()) >= set(trace_mod.REQUIRED_TIMESTAMP_KEYS),
                    "all required timestamp keys present")
    return fails


def case_write_and_read_back() -> int:
    print("\n--- case: write_trace produces a readable conforming file ---", flush=True)
    with tempfile.TemporaryDirectory() as td:
        b = trace_mod.TraceBuilder(
            run_id=trace_mod.make_run_id("write read test"),
            intent="write read test",
            url="https://example.com",
            action="navigate",
            target="https://example.com",
            value=None,
        )
        b.risk_level = "low"
        b.approval_state = "dry_run"
        b.failure_mode = "ok"
        path = trace_mod.write_trace(b, Path(td))
        fails = 0
        fails += expect(path.exists(), "trace file exists")
        fails += expect(path.name == "trace.json", "filename is trace.json")
        loaded = json.loads(path.read_text())
        fails += expect(loaded["run_id"] == b.run_id, "run_id roundtrip")
        fails += expect(loaded["approval_state"] == "dry_run", "approval_state roundtrip")
        fails += expect(trace_mod.validate(loaded) == [], "loaded trace validates")
        index = Path(td) / "INDEX.md"
        fails += expect(index.exists(), "INDEX.md created")
        fails += expect(b.run_id in index.read_text(), "INDEX.md contains the run_id")
        return fails


def case_refusal_trace_shape() -> int:
    print("\n--- case: refusal trace conforms ---", flush=True)
    with tempfile.TemporaryDirectory() as td:
        b = trace_mod.TraceBuilder(
            run_id=trace_mod.make_run_id("refusal test"),
            intent="refusal test",
            url="https://chatgpt.com/",
            action="click",
            target='[data-testid="send-button"]',
            value=None,
        )
        b.risk_level = "high"
        b.approval_state = "refused"
        b.approval_source = "pre-flight refusal: R-FS-001 (AI chat surface)"
        b.preflight["denylist_checks_passed"] = False
        b.preflight["classifier_rules_fired"] = ["R-FS-001"]
        b.failure_mode = "refused_forbidden_surface"
        path = trace_mod.write_trace(b, Path(td))
        loaded = json.loads(path.read_text())
        fails = 0
        fails += expect(trace_mod.validate(loaded) == [], "refusal trace validates")
        fails += expect(loaded["execution"]["executed"] is False, "executed=false on refusal")
        fails += expect(loaded["evidence"]["before_text_first_400"] is None,
                        "before_text_first_400 is null on pre-flight refusal")
        fails += expect("R-FS-001" in loaded["preflight"]["classifier_rules_fired"],
                        "rules_fired contains R-FS-001")
        return fails


def case_validate_catches_bad_failure_mode() -> int:
    print("\n--- case: validate() rejects unknown failure_mode ---", flush=True)
    d = {
        "schema_version": TRACE_SCHEMA_VERSION,
        "run_id": "x",
        "intent": "x",
        "url": "x",
        "action": "click",
        "target": "x",
        "value": None,
        "risk_level": "low",
        "approval_state": "abort",
        "approval_source": "",
        "preflight": {"webclaw_artifact_path": None, "webclaw_failure_flag": "ok",
                      "denylist_checks_passed": True, "classifier_rules_fired": []},
        "execution": {"executed": False, "before_snapshot": None, "after_snapshot": None,
                      "selector_resolved_at_execute": False, "playwright_tool_used": None, "duration_ms": None},
        "failure_mode": "totally_invented_flag",
        "evidence": {"before_text_first_400": None, "after_text_first_400": None, "redactions_applied": []},
        "timestamps": {k: None for k in trace_mod.REQUIRED_TIMESTAMP_KEYS},
        "notes": "",
    }
    errs = trace_mod.validate(d)
    fails = 0
    fails += expect(any("failure_mode" in e for e in errs), f"validate flagged bad failure_mode (errs={errs})")
    return fails


def main() -> int:
    cases = (
        case_builder_to_dict_validates,
        case_write_and_read_back,
        case_refusal_trace_shape,
        case_validate_catches_bad_failure_mode,
    )
    total_fails = sum(c() for c in cases)
    print("", flush=True)
    print(f"--- trace smoke result: {len(cases)} cases; {total_fails} assertion failures ---", flush=True)
    return 0 if total_fails == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
