# Governance Record — PulseOS Operator-Local Telemetry Exception

A narrow, signed exception to the AI OS read-only posture, for the PulseOS
Phase 3 workflow event emitter. Established by a real Codex CLI review and
signed by Parth.

- **Date signed:** 2026-05-18
- **Signed by:** Parth (operator session)
- **Basis:** `docs/ai-os/pulseos/11-phase-3-event-emitter.md` §2 ·
  `docs/ai-os/pulseos/codex-review-phase-3.md`

## The exception

> **PulseOS remains read-only. The workflow operator may append local,
> non-authoritative telemetry facts to a bounded log. No PulseOS component may
> write, emit, trigger, schedule, or act on those facts.**

This is **not** Phase-6-gated action capability: an emitted event records an
operator-observed workflow *fact* and does not execute, trigger, authorize,
dispatch, mutate product state, call a tool, or notify any system. It is **not**
"just another log" either — it is this single, named exception, no wider.

## Scope — what the exception permits

- The workflow operator (Claude Code) may run `pulse-emit` to append **one
  schema-valid, non-imperative event** to a single bounded, local, git-ignored
  log at `tools/dashboard/pulseos/.pulseos/events.jsonl`.

## The bright line — what it does NOT permit

The exception is void, and the behaviour must stop, the moment any emitted
event causes work to start, an approval to be granted, a tool to run, a
notification to send, another event to emit, memory to mutate, or an agent to
change behaviour automatically. Also out of scope and still blocked:

- any PulseOS write path; a dashboard "emit" UI; an event-writing API route;
- any daemon, watcher, scheduler, auto-emitter, or consumer-triggered emission;
- treating a `human.approval.required` (or similar) event as an actual
  approval; using the log as an audit, memory, or authorization source;
- the Phase 6 action layer, which remains design-only and untouched.

The runtime log is **non-authoritative, non-audit, local-only, and
disposable**. It is not evidence and not a source of truth.

## Review status

Codex CLI verdict on the Phase 3 plan: **MODIFY** — ruled this an
"operator-local telemetry exception" and required the bounds now in
`11-phase-3-event-emitter.md` §4–§7. Codex critiques; this signed record is
Parth's authorization. Any widening of this exception requires a new review
and a new signature.
