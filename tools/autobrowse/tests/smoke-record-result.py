#!/usr/bin/env python3
"""Smoke tests for the --record-result helper in Autobrowse v0.1 CLI.

Covers:
  1. record-result on an approved-but-not-executed trace transitions it to executed=true
  2. record-result refuses executed=true on a non-approved trace
  3. record-result writes atomically (trace remains valid mid-write)
  4. record-result appends an [updated] INDEX.md row
  5. record-result rejects unknown failure_mode values
  6. record-result rejects empty invocation (no field flags)

Stdlib only. Uses tempdirs so production runs/ is untouched.

    python3 ~/AI-Agent-Setup/tools/autobrowse/tests/smoke-record-result.py
"""

from __future__ import annotations

import json
import subprocess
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
ENTRY_SCRIPT = PKG_ROOT / "scripts" / "autobrowse.py"


def expect(condition: bool, label: str) -> int:
    print(f"  [{PASS if condition else FAIL}] {label}", flush=True)
    return 0 if condition else 1


def _make_trace(approval_state: str, executed: bool = False) -> tuple[Path, dict, Path]:
    """Build and write a fresh trace; return (trace_path, trace_dict, trace_dir)."""
    td = Path(tempfile.mkdtemp(prefix="ab-rec-"))
    b = trace_mod.TraceBuilder(
        run_id=trace_mod.make_run_id("record-result smoke fixture"),
        intent="record-result smoke fixture",
        url="https://example.com",
        action="click",
        target="button 'Close'",
        value=None,
    )
    b.risk_level = "low"
    b.approval_state = approval_state
    b.execution["executed"] = executed
    b.failure_mode = "ok"
    trace_path = trace_mod.write_trace(b, td)
    return trace_path, b.to_dict(), td


def _run_cli(*flags: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["/usr/bin/python3", str(ENTRY_SCRIPT), *flags],
        capture_output=True,
        text=True,
        timeout=30,
    )


def case_approved_to_executed() -> int:
    print("\n--- case: record-result on approved trace transitions to executed=true ---", flush=True)
    trace_path, _, _ = _make_trace(approval_state="approve", executed=False)

    proc = _run_cli(
        "--record-result", str(trace_path),
        "--executed", "true",
        "--after-snapshot", str(trace_path.parent / "after.html"),
        "--duration-ms", "342",
        "--result-note", "executed via Claude Code Playwright MCP",
    )
    fails = 0
    fails += expect(proc.returncode == 0, f"CLI exits 0 (got {proc.returncode}, stderr={proc.stderr[:200]})")

    loaded = json.loads(trace_path.read_text())
    fails += expect(trace_mod.validate(loaded) == [], "patched trace validates")
    fails += expect(loaded["execution"]["executed"] is True, "execution.executed == True")
    fails += expect(loaded["execution"]["duration_ms"] == 342, "execution.duration_ms == 342")
    fails += expect(loaded["execution"]["selector_resolved_at_execute"] is True, "selector_resolved_at_execute == True")
    fails += expect(loaded["timestamps"]["action_executed"] is not None, "action_executed timestamp set")
    fails += expect("executed via Claude Code Playwright MCP" in (loaded["notes"] or ""), "notes appended (not overwritten)")
    return fails


def case_refuse_executed_on_unapproved() -> int:
    print("\n--- case: record-result refuses executed=true on non-approve trace ---", flush=True)
    trace_path, _, _ = _make_trace(approval_state="dry_run", executed=False)

    proc = _run_cli(
        "--record-result", str(trace_path),
        "--executed", "true",
    )
    fails = 0
    fails += expect(proc.returncode == 2, f"CLI exits 2 (got {proc.returncode})")
    fails += expect("approval_state" in proc.stdout, "stdout names approval_state in refusal")

    loaded = json.loads(trace_path.read_text())
    fails += expect(loaded["execution"]["executed"] is False, "trace executed remains false (not mutated)")
    return fails


def case_index_md_appended() -> int:
    print("\n--- case: record-result appends [updated] row to INDEX.md ---", flush=True)
    trace_path, _, trace_dir = _make_trace(approval_state="approve", executed=False)
    index_before = (trace_dir / "INDEX.md").read_text()

    _run_cli(
        "--record-result", str(trace_path),
        "--executed", "true",
        "--result-note", "test of index append",
    )
    index_after = (trace_dir / "INDEX.md").read_text()

    fails = 0
    fails += expect(len(index_after.splitlines()) > len(index_before.splitlines()),
                    "INDEX.md gained at least one line")
    fails += expect("[updated]" in index_after, "INDEX.md contains [updated] marker")
    return fails


def case_unknown_failure_mode_rejected() -> int:
    print("\n--- case: --failure-mode rejects unknown enum value ---", flush=True)
    trace_path, _, _ = _make_trace(approval_state="approve", executed=False)

    proc = _run_cli(
        "--record-result", str(trace_path),
        "--failure-mode", "not_a_real_enum_value",
    )
    fails = 0
    fails += expect(proc.returncode == 2, f"CLI exits 2 (got {proc.returncode})")
    fails += expect("not in allowed enum" in proc.stdout, "stdout explains enum mismatch")
    return fails


def case_empty_invocation_refused() -> int:
    print("\n--- case: --record-result with no field flags refuses ---", flush=True)
    trace_path, _, _ = _make_trace(approval_state="approve", executed=False)

    proc = _run_cli("--record-result", str(trace_path))
    fails = 0
    fails += expect(proc.returncode == 2, f"CLI exits 2 (got {proc.returncode})")
    fails += expect("no field flags" in proc.stdout, "stdout names the missing flags")
    return fails


def case_atomic_write_preserves_validity() -> int:
    print("\n--- case: atomic write produces a file that re-validates ---", flush=True)
    trace_path, _, _ = _make_trace(approval_state="approve", executed=False)
    proc = _run_cli(
        "--record-result", str(trace_path),
        "--executed", "true",
        "--after-text", "After-action page body — first words for evidence.",
    )
    fails = 0
    fails += expect(proc.returncode == 0, f"CLI exits 0 (got {proc.returncode})")
    # File exists, no leftover .tmp siblings
    tmp_siblings = list(trace_path.parent.glob(".trace-*.json.tmp"))
    fails += expect(not tmp_siblings, f"no leftover tmp files (got {tmp_siblings})")
    loaded = json.loads(trace_path.read_text())
    fails += expect(trace_mod.validate(loaded) == [], "patched trace validates")
    fails += expect(loaded["evidence"]["after_text_first_400"].startswith("After-action"),
                    "after_text_first_400 set")
    return fails


def main() -> int:
    cases = (
        case_approved_to_executed,
        case_refuse_executed_on_unapproved,
        case_index_md_appended,
        case_unknown_failure_mode_rejected,
        case_empty_invocation_refused,
        case_atomic_write_preserves_validity,
    )
    total_fails = sum(c() for c in cases)
    print("", flush=True)
    print(f"--- record-result smoke result: {len(cases)} cases; {total_fails} assertion failures ---", flush=True)
    return 0 if total_fails == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
