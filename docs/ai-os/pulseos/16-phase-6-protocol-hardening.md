# PulseOS Phase 6 — Protocol Hardening

> ⚠️ **Numbering:** this is **Codex PulseOS build Phase 6 — a safe, read-only
> slice.** It is **NOT** the AI-OS roadmap's "Phase 6" action layer (that is
> Codex PulseOS Phase 11/12, and stays blocked). See
> `codex-review-remaining-roadmap.md` §"Phase-numbering disambiguation".

Phase 6 hardens the event protocol: it makes the **reader** enforce the same
non-imperative payload rules the **emitter** already enforces, and adds a guard
suite that proves — at both ends of the pipeline — that an event can never
become a command.

- **Builds on:** Phase 3 (`pulse-emit` + the emission protocol).
- **Approval of record:** the Codex CLI remaining-roadmap review
  (`codex-review-remaining-roadmap.md`) — *"Tighten event validation, test
  invalid local logs, document accepted emission cadence, add guard tests
  proving events never become commands."*
- **Status:** **Phase 6 COMPLETE — 2026-05-18.** Slices 1–3 implemented,
  tested, committed.
- **Date:** 2026-05-18.

## 1. The gap

Phase 3's `pulse-emit` validates events hard — forbidden payload keys, scalar
values only. But the **reader** (`validateEvent`) only checked the envelope; it
trusted that `pulse-emit` was the only writer of `.pulseos/events.jsonl`.

The local event log is a **plain file**. Anyone — a hand edit, an unrelated
script, a copy-paste — can append a line. If that line carried
`payload: { command: "rm -rf /" }`, the old reader accepted it and the Observer
rendered it. Nothing executed it (PulseOS has no consumer that runs events),
but a command-shaped event reaching the UI is a protocol breach.

## 2. Reader-side payload enforcement

`FORBIDDEN_PAYLOAD_KEYS` is now a **canonical list in `schema.ts`**.
`validateEvent` (the reader) enforces it: an event whose payload contains an
imperative / authority / secret key (`command`, `exec`, `approve`, `token`,
`next_step`, …) **or a non-scalar value** is rejected and surfaced as
`invalid` — it never renders.

This is **defence in depth** — the reader no longer trusts the log. The change
only makes validation *stricter*: every previously-valid fixture and local
event still passes (none uses a forbidden key or a nested value), so the
51→75-test suite and the Observer are unaffected.

`pulse-emit.mjs` (plain JS, cannot import the TS schema) keeps a mirror copy of
the list; a **parity test** fails the build if the reader's and emitter's lists
ever drift.

## 3. The events ≠ commands guard suite

`lib/pulse/guard.test.ts` proves the bright line of
`12-emission-protocol.md` — *an event records a fact that already happened; it
must never instruct, authorize, or trigger anything* — as executable tests:

- the reader **and** the emitter reject every forbidden payload key;
- an approval event cannot itself encode an approval (`{approved: true}` is
  rejected);
- a handoff event cannot encode authority to act (`{authorize: …}` is rejected);
- a structured instruction object cannot ride inside a payload value;
- a command-bearing local log yields **zero** valid events — the Observer
  falls back to the curated fixture; an imperative log is never the source.

## 4. Accepted emission cadence

Emission is a **manual discipline**, not automation (`11-phase-3-event-emitter.md`
§5). The accepted cadence:

- **One event per real workflow milestone** — the operator runs `pulse-emit`
  by hand at points like `task.created` → `gitnexus.analysis` →
  `codex.plan.ready` → `agent.handoff` → `claude.execution.started` →
  `test.*` → `memory.updated` → `task.completed`.
- **Retrospective only** — emit *after* the milestone happened, never before.
- **Bounded** — the log is count-capped (`MAX_EVENTS = 2000`, most-recent).
- **Abnormal cadence** — a burst of events, an event emitted by anything other
  than the operator, an emit triggered by reading a file / git / another
  event, or any emit-on-consume loop. None of these exist; any of them would
  breach the telemetry exception (`12-emission-protocol.md` §"Governance
  boundary") and must stop immediately.

PulseOS itself **never emits** — it only reads. There is no auto-emitter, no
scheduler, no watcher.

## 5. Safety invariants (binding — all hold)

1. `validateEvent` stays **pure** — classification only, no I/O, no execution.
2. Hardening is **strictly more restrictive** — it rejects more, accepts
   nothing new; no new capability.
3. A rejected event is **surfaced as `invalid`**, never silently dropped and
   never rendered.
4. **No new write path, no new route.** The reader change is read-side only.
5. PulseOS still **never emits, schedules, or acts on** an event.
6. No daemon, watcher, scheduler, WebSocket, or autonomous loop is added.

## 6. Slices

1. **Reader hardening — DONE** (`3ba745b`). Canonical `FORBIDDEN_PAYLOAD_KEYS`
   in `schema.ts`; `validateEvent` enforces forbidden keys + scalar-only
   payloads; +4 vitest tests (incl. a command-bearing log line surfaced as
   invalid).
2. **Guard suite — DONE** (`9106783`). `lib/pulse/guard.test.ts` (6 tests) +
   the schema↔emitter `FORBIDDEN_PAYLOAD_KEYS` parity test. Test-only.
3. **Docs — DONE.** This document.

## 7. Tests / build

`npm test` — 75 passing (was 68; +4 reader, +6 guard, +1 parity). `npm run
build` clean. GitNexus `detect_changes` before each commit: LOW risk, 0
affected processes.

## 8. What Phase 6 does NOT do

This phase adds **no** action capability. It is the opposite — it tightens a
read-only guard. No phone, no approval capture, no action button, no watcher,
no daemon, no autonomous loop. The action layer (the AI-OS "Phase 6" / Codex
PulseOS Phase 11–12) stays blocked. Next safe slice: **Phase 7 — Read-Only
Tool Inventory Expansion** (`codex-review-remaining-roadmap.md`).
