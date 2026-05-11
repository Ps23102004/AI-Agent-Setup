"""Autobrowse v0.1 CLI — single-action, human-gated.

Stdlib only.

Usage (planned, v0.1):
  python -m autobrowse.cli \
      --intent "Click the Close button on example.com cookie banner" \
      --url https://example.com \
      --action click \
      --target "button accessible-name 'Close'" \
      --dry-run \
      --trace-dir ~/AI-Agent-Setup/tools/autobrowse/runs

Lifecycle: intake → pre-flight → Webclaw read → classify → approval gate
            → execute one (hand-off in v0.1) → trace write → STOP.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Optional

from . import ALLOWED_ACTIONS, APPROVAL_KEYWORDS
from . import classifier
from . import playwright_bridge
from . import trace as trace_mod
from . import webclaw_bridge


DEFAULT_TRACE_DIR = Path.home() / "AI-Agent-Setup" / "tools" / "autobrowse" / "runs"


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="autobrowse",
        description=(
            "Single-action, human-gated Autobrowse v0.1. "
            "Reads target page via Webclaw, classifies via rule table, surfaces a "
            "binding approval gate, hands off ONE Playwright action to Claude Code "
            "MCP on `approve`, captures evidence, writes one trace, STOPS."
        ),
    )
    # Primary-mode args (required unless --record-result is set; enforced manually).
    p.add_argument("--intent", help="one-line user intent (required in primary mode)")
    p.add_argument("--url", help="target URL (required in primary mode)")
    p.add_argument(
        "--action",
        choices=ALLOWED_ACTIONS,
        help=f"one of {ALLOWED_ACTIONS} (required in primary mode)",
    )
    p.add_argument(
        "--target",
        help="selector or accessible-name (required in primary mode)",
    )
    p.add_argument("--value", default=None, help="text for type / option for select; null otherwise")
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="halt BEFORE the interactive approval gate; classifier + Webclaw still run; trace is written with approval_state=dry_run",
    )
    p.add_argument(
        "--trace-dir",
        default=str(DEFAULT_TRACE_DIR),
        help=f"directory to write run folders into (default: {DEFAULT_TRACE_DIR})",
    )
    p.add_argument(
        "--skip-webclaw",
        action="store_true",
        help="(for smoke tests) skip the Webclaw read step; webclaw_failure_flag is set to 'ok' synthetically",
    )

    # Record-result mode: patch an existing trace after Claude Code performs
    # the MCP action. Mutually exclusive with primary-mode args.
    rec = p.add_argument_group(
        "record-result mode",
        "Patch an existing trace.json after Claude Code performs the Playwright MCP "
        "action that was handed off at the approval gate. No browser action is taken.",
    )
    rec.add_argument(
        "--record-result",
        dest="record_result",
        default=None,
        help="path to an existing trace.json to update; switches into record-result mode",
    )
    rec.add_argument(
        "--executed",
        choices=("true", "false"),
        default=None,
        help="set execution.executed (only valid when the trace's approval_state is 'approve')",
    )
    rec.add_argument(
        "--after-snapshot",
        default=None,
        help="path to the after-action snapshot file; stored in execution.after_snapshot",
    )
    rec.add_argument(
        "--after-text",
        default=None,
        help="optional verbatim post-action text (first 400 chars stored in evidence.after_text_first_400)",
    )
    rec.add_argument(
        "--duration-ms",
        type=int,
        default=None,
        help="execution wall-clock duration in milliseconds; stored in execution.duration_ms",
    )
    rec.add_argument(
        "--result-note",
        default=None,
        help="one-line operator note; appended to trace.notes (does not overwrite)",
    )
    rec.add_argument(
        "--failure-mode",
        default=None,
        help="override the trace's failure_mode (must be a valid enum value); use sparingly",
    )
    return p


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    # Record-result mode: short-circuit. Patch the existing trace and exit.
    if args.record_result is not None:
        return _record_result(args)

    # Primary-mode arg validation (deferred because record-result needs --intent/etc. optional).
    missing = [
        name
        for name, val in (("--intent", args.intent), ("--url", args.url),
                          ("--action", args.action), ("--target", args.target))
        if not val
    ]
    if missing:
        parser.error(f"primary mode requires: {' '.join(missing)}")

    intent = args.intent
    url = args.url
    action = args.action
    target = args.target
    value = args.value
    dry_run = args.dry_run
    trace_dir = Path(args.trace_dir).expanduser()
    trace_dir.mkdir(parents=True, exist_ok=True)

    run_id = trace_mod.make_run_id(intent)
    builder = trace_mod.TraceBuilder(
        run_id=run_id,
        intent=intent,
        url=url,
        action=action,
        target=target,
        value=value,
    )

    # --- Pre-flight classification (BEFORE Webclaw, so we never fetch a denied surface) ---
    classification = classifier.classify(action=action, url=url, target=target, value=value, intent=intent)
    builder.preflight["classifier_rules_fired"] = list(classification.rules_fired)
    builder.risk_level = classification.risk_level
    builder.timestamps["preflight_complete"] = trace_mod.utc_now_iso()

    if classification.is_refusal():
        builder.failure_mode = classification.failure_mode or "refused_high_risk"
        builder.approval_state = "refused"
        builder.approval_source = f"pre-flight refusal: {','.join(classification.rules_fired)} ({classification.reason})"
        builder.preflight["denylist_checks_passed"] = False
        if classification.failure_mode in ("helix_token", "secret_pattern"):
            builder.evidence["redactions_applied"].append(classification.failure_mode)
        path = trace_mod.write_trace(builder, trace_dir)
        _print_refusal(classification, path)
        return 2

    # --- Webclaw read step (mandatory unless --skip-webclaw) ---
    if not args.skip_webclaw:
        if not webclaw_bridge.available():
            builder.failure_mode = "network"
            builder.approval_state = "refused"
            builder.approval_source = "pre-flight refusal: Webclaw CLI not available"
            builder.preflight["webclaw_failure_flag"] = "network"
            builder.notes = "Webclaw v0 not callable from ~/AI-Agent-Setup/tools/webclaw/.venv/"
            path = trace_mod.write_trace(builder, trace_dir)
            _print_line(f"REFUSED: Webclaw v0 not available. Trace: {path}")
            return 2

        wc = webclaw_bridge.read(url=url, run_id=run_id)
        builder.preflight["webclaw_failure_flag"] = wc.failure_flag
        builder.preflight["webclaw_artifact_path"] = wc.artifact_path
        if wc.text:
            trace_mod.write_text_snapshot(trace_dir, run_id, "before.html", wc.text)
            builder.execution["before_snapshot"] = str(
                (trace_dir / run_id / "before.html").resolve()
            )
            builder.evidence["before_text_first_400"] = wc.text[:400]

        # Hard refusals — never proceed to approval gate
        if wc.failure_flag in ("auth_required", "captcha", "policy_violation", "refused_robots"):
            builder.failure_mode = wc.failure_flag if wc.failure_flag in (
                "auth_required",
                "captcha",
            ) else "refused_high_risk"
            builder.approval_state = "refused"
            builder.approval_source = f"webclaw refused: {wc.failure_flag} ({wc.error or 'no detail'})"
            path = trace_mod.write_trace(builder, trace_dir)
            _print_line(f"REFUSED: Webclaw returned '{wc.failure_flag}'. Trace: {path}")
            return 2
        # Soft signals — flag in notes, but allow operator decision at approval gate
        if not wc.ok:
            builder.notes = (builder.notes + " | " if builder.notes else "") + (
                f"webclaw soft signal: {wc.failure_flag} — proceed with caution"
            )
    else:
        builder.preflight["webclaw_failure_flag"] = "ok"
        builder.notes = "Webclaw read skipped via --skip-webclaw (smoke-test mode)"

    # --- Build the Playwright plan (still no execution; v0.1 hands off) ---
    plan = playwright_bridge.build_plan(action=action, url=url, target=target, value=value)
    builder.execution["playwright_tool_used"] = plan.tool

    # --- Approval gate ---
    if dry_run:
        builder.approval_state = "dry_run"
        builder.approval_source = "dry-run flag set; approval gate skipped"
        builder.notes = (builder.notes + " | " if builder.notes else "") + (
            "dry-run: pre-flight + Webclaw passed; approval gate not exercised; no execution"
        )
        path = trace_mod.write_trace(builder, trace_dir)
        _print_dry_run_summary(builder, classification, plan, path)
        return 0

    _print_approval_prompt(builder, classification, plan)
    builder.timestamps["approval_requested"] = trace_mod.utc_now_iso()

    try:
        keyword = input("> ").strip().lower()
    except EOFError:
        keyword = "abort"
    builder.timestamps["approval_received"] = trace_mod.utc_now_iso()

    if keyword not in APPROVAL_KEYWORDS:
        builder.approval_state = "abort"
        builder.approval_source = f"unknown keyword '{keyword}' — treated as abort"
        builder.failure_mode = "ok"  # abort is graceful, not a failure
        path = trace_mod.write_trace(builder, trace_dir)
        _print_line(f"ABORT: unrecognized keyword. Trace: {path}")
        return 0

    builder.approval_state = keyword
    builder.approval_source = "live user @ approval gate"

    if keyword == "abort":
        builder.failure_mode = "ok"
        path = trace_mod.write_trace(builder, trace_dir)
        _print_line(f"Aborted. Trace: {path}")
        return 0

    if keyword == "edit":
        builder.failure_mode = "ok"
        builder.notes = (builder.notes + " | " if builder.notes else "") + (
            "edit requested — re-invoke CLI with new tuple; this trace records the abandoned attempt"
        )
        path = trace_mod.write_trace(builder, trace_dir)
        _print_line(f"Edit requested. Re-invoke CLI with new args. Trace: {path}")
        return 0

    if keyword == "manual":
        builder.failure_mode = "ok"
        builder.notes = (builder.notes + " | " if builder.notes else "") + (
            "manual fallback engaged; operator performs the action in the headed Chromium window"
        )
        path = trace_mod.write_trace(builder, trace_dir)
        _print_line(
            f"Manual fallback engaged. Plan:\n{plan.to_text()}\n\n"
            f"Perform this action manually in the headed window.\n"
            f"Trace: {path}"
        )
        return 0

    # keyword == "approve"
    # v0.1 does not call Playwright MCP from Python — print hand-off notice.
    builder.failure_mode = "ok"
    builder.execution["executed"] = False  # set to True later by --record-result (v0.2)
    builder.notes = (builder.notes + " | " if builder.notes else "") + (
        "approval received; Autobrowse v0.1 hands off execution to Claude Code Playwright MCP; "
        "executed=false in this trace because v0.1 cannot perform the MCP call from Python"
    )
    path = trace_mod.write_trace(builder, trace_dir)
    _print_line(playwright_bridge.hand_off_notice(plan, str(path)))
    return 0


# ---------- record-result mode ----------

def _record_result(args: argparse.Namespace) -> int:
    """Load an existing trace, patch the requested fields, atomic-write back.

    No browser action. No new run folder. The trace must already exist on disk
    and conform to autobrowse-v0-trace.0. Refuses to set executed=true on a
    trace whose approval_state is not 'approve'.
    """
    trace_path = Path(args.record_result).expanduser()
    try:
        trace = trace_mod.load_trace(trace_path)
    except (FileNotFoundError, ValueError) as exc:
        _print_line(f"REFUSED: {exc}")
        return 2

    changed: list[str] = []

    if args.executed is not None:
        new_executed = (args.executed == "true")
        if new_executed and trace.get("approval_state") != "approve":
            _print_line(
                f"REFUSED: cannot set executed=true on trace with approval_state="
                f"{trace.get('approval_state')!r}. Use --record-result only after a "
                f"trace was approved at the gate."
            )
            return 2
        trace["execution"]["executed"] = new_executed
        if new_executed:
            trace["execution"]["selector_resolved_at_execute"] = True
            trace["timestamps"]["action_executed"] = trace_mod.utc_now_iso()
        changed.append(f"execution.executed={new_executed}")

    if args.after_snapshot is not None:
        snap_path = Path(args.after_snapshot).expanduser()
        if not snap_path.exists():
            _print_line(
                f"WARNING: --after-snapshot path does not exist on disk: {snap_path}\n"
                f"         Storing the path anyway; create the file before sharing the trace."
            )
        trace["execution"]["after_snapshot"] = str(snap_path)
        changed.append(f"execution.after_snapshot={snap_path}")

    if args.after_text is not None:
        trace["evidence"]["after_text_first_400"] = args.after_text[:400]
        changed.append("evidence.after_text_first_400=(set)")

    if args.duration_ms is not None:
        if args.duration_ms < 0:
            _print_line("REFUSED: --duration-ms must be non-negative")
            return 2
        trace["execution"]["duration_ms"] = int(args.duration_ms)
        changed.append(f"execution.duration_ms={args.duration_ms}")

    if args.result_note is not None:
        existing = trace.get("notes") or ""
        suffix = f"[record-result {trace_mod.utc_now_iso()}] {args.result_note}"
        trace["notes"] = (existing + " | " + suffix) if existing else suffix
        changed.append("notes=(appended)")

    if args.failure_mode is not None:
        if args.failure_mode not in trace_mod.ALLOWED_FAILURE_MODES:
            _print_line(
                f"REFUSED: failure_mode {args.failure_mode!r} not in allowed enum "
                f"{trace_mod.ALLOWED_FAILURE_MODES}"
            )
            return 2
        trace["failure_mode"] = args.failure_mode
        changed.append(f"failure_mode={args.failure_mode}")

    if not changed:
        _print_line(
            "REFUSED: --record-result called with no field flags. Provide at least one of: "
            "--executed, --after-snapshot, --after-text, --duration-ms, --result-note, --failure-mode."
        )
        return 2

    # Bump trace_written to mark this update; preserve all other timestamps.
    trace["timestamps"]["trace_written"] = trace_mod.utc_now_iso()

    # Validate, atomic-write, append index row.
    try:
        trace_mod.atomic_write_trace(trace_path, trace)
    except ValueError as exc:
        _print_line(f"REFUSED: {exc}")
        return 2

    # Append a fresh INDEX row marked as an update so the audit log preserves history.
    trace_dir = trace_path.parent.parent  # <trace-dir>/<run_id>/trace.json → <trace-dir>
    try:
        trace_mod.append_index_row(trace_dir, trace, marker="[updated]")
    except OSError as exc:
        # Non-fatal — the trace itself is the authoritative artifact.
        _print_line(f"WARNING: could not append INDEX.md row: {exc}")

    _print_record_summary(trace, trace_path, changed)
    return 0


def _print_record_summary(trace: dict, trace_path: Path, changed: list[str]) -> None:
    print("\n=== AUTOBROWSE v0.1 — RECORD-RESULT ===", flush=True)
    print(f"  Trace:          {trace_path}", flush=True)
    print(f"  run_id:         {trace.get('run_id')}", flush=True)
    print(f"  approval_state: {trace.get('approval_state')}", flush=True)
    print(f"  executed:       {trace.get('execution', {}).get('executed')}", flush=True)
    print(f"  failure_mode:   {trace.get('failure_mode')}", flush=True)
    print("  Fields updated:", flush=True)
    for c in changed:
        print(f"    - {c}", flush=True)
    print("========================================\n", flush=True)


# ---------- printers (stdout-only; no logging library) ----------

def _print_line(s: str) -> None:
    print(s, flush=True)


def _print_refusal(classification: classifier.Classification, trace_path: Path) -> None:
    print("\n=== AUTOBROWSE v0.1 — REFUSED (pre-flight) ===", flush=True)
    print(f"  Reason:       {classification.reason}", flush=True)
    print(f"  Rules fired:  {','.join(classification.rules_fired) or '(none)'}", flush=True)
    print(f"  Risk level:   {classification.risk_level}", flush=True)
    print(f"  failure_mode: {classification.failure_mode}", flush=True)
    print(f"  Trace:        {trace_path}", flush=True)
    print("==============================================\n", flush=True)


def _print_approval_prompt(
    builder: trace_mod.TraceBuilder,
    classification: classifier.Classification,
    plan: playwright_bridge.PlaywrightPlan,
) -> None:
    before_first_60 = (builder.evidence.get("before_text_first_400") or "")[:60]
    print("\nAutobrowse v0 — single-action approval required\n", flush=True)
    print(f"Intent:       {builder.intent}", flush=True)
    print(f"URL:          {builder.url}", flush=True)
    print(f"Action:       {builder.action}", flush=True)
    print(f"Target:       {builder.target}", flush=True)
    print(f"Value:        {builder.value if builder.value is not None else '(null)'}", flush=True)
    print(f"Risk level:   {classification.risk_level}", flush=True)
    print(f"Rules fired:  {','.join(classification.rules_fired) or '(none — default low)'}", flush=True)
    print("", flush=True)
    print("Page context (first 60 chars of Webclaw before-read):", flush=True)
    print(f'"{before_first_60}"', flush=True)
    print("", flush=True)
    print("Keywords:", flush=True)
    print("  approve   — hand off this single action to Claude Code Playwright MCP", flush=True)
    print("  edit      — re-stage with a different target/value/action", flush=True)
    print("  manual    — print plan + snapshot, you do it yourself in the headed window", flush=True)
    print("  abort     — halt, save state, no action taken", flush=True)
    print("", flush=True)


def _print_dry_run_summary(
    builder: trace_mod.TraceBuilder,
    classification: classifier.Classification,
    plan: playwright_bridge.PlaywrightPlan,
    trace_path: Path,
) -> None:
    print("\n=== AUTOBROWSE v0.1 — DRY-RUN SUMMARY ===", flush=True)
    print(f"  Intent:       {builder.intent}", flush=True)
    print(f"  URL:          {builder.url}", flush=True)
    print(f"  Action:       {builder.action}", flush=True)
    print(f"  Target:       {builder.target}", flush=True)
    print(f"  Risk level:   {classification.risk_level}", flush=True)
    print(f"  Rules fired:  {','.join(classification.rules_fired) or '(none — default low)'}", flush=True)
    print(f"  Webclaw flag: {builder.preflight['webclaw_failure_flag']}", flush=True)
    print(f"  Trace:        {trace_path}", flush=True)
    print("  Would-execute plan (NOT EXECUTED in dry-run):", flush=True)
    for line in plan.to_text().splitlines():
        print(f"  {line}", flush=True)
    print("===========================================\n", flush=True)


if __name__ == "__main__":
    sys.exit(main())
