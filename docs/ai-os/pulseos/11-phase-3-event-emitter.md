# PulseOS Phase 3 — Workflow Event Emitter (Plan)

Phase 3 makes the Observer's **event feed and node graph real** — by having the
workflow *emit* `PulseEvent`s as it works. This is the plan only.

- **Builds on:** Phase 1 (Observer) + Phase 2 (real liveness + signals).
- **Reviewed:** real Codex CLI — verdict **MODIFY**; the 5 required changes are
  applied here (`codex-review-phase-3.md`).
- **Status:** **Phase 3 COMPLETE — 2026-05-18.** §2 exception signed; Slices
  1–3 (emitter · Observer ingestion · emission protocol + proof event) all
  implemented, tested, and committed (`9f1d3e3`, `713bf86`, + Slice 3).
- **Date:** 2026-05-18.

## 1. The gap

Phase 2 made *liveness* and *infrastructure signals* real, but the event feed
and the graph are still the **curated fixture**. The Phase 2 Codex review
established why: `PulseEvent`s are task/workflow facts (`task.created`,
`codex.plan.ready`, `agent.handoff`, …) and **nothing read-only can observe
them**. The only honest way to make them real is for the **workflow itself to
emit them** — which is a *write*.

## 2. Governance — the operator-local telemetry exception

Emitting an event means appending a line to a log: a *write*. PulseOS Phases
1–2 have been strictly read-only. The Codex review **ruled** on how to treat
this:

> It is **not** Phase-6-gated action capability — because the write records an
> operator-observed workflow *fact* and does not execute, trigger, authorize,
> dispatch, mutate product state, call tools, or notify systems. But it is
> **not** "just another log" either. It is a **narrow operator-local telemetry
> exception**, and it needs an explicit governance record.

**The governance record (to be signed by Parth — §9 decision 1):**

> *PulseOS remains read-only. The workflow operator may append local,
> non-authoritative telemetry facts to a bounded log. No PulseOS component may
> write, emit, trigger, schedule, or act on those facts.*

**The bright line.** This stays a telemetry exception **only** while every
bound in §6 holds. It **becomes a Phase-6 action / autonomy surface** — and
must stop immediately — the moment any emitted event causes work to start, an
approval to be granted, a tool to run, a notification to send, another event
to emit, memory to mutate, or an agent to change behaviour automatically.

**Signed: 2026-05-18 by Parth.** The signed governance record lives at
`../governance/pulseos-telemetry-exception.md`. Slice 1 (the emitter) proceeds
within the §6 bounds; Slices 2–3 still need an explicit go-ahead.

## 3. Design — *as built in Slice 1*

- **The log** — a separate append-only JSONL at
  `tools/dashboard/pulseos/.pulseos/events.jsonl`: **local, git-ignored,
  bounded, and explicitly non-authoritative — not an audit log, not a memory
  store, not an authorization source, and disposable.** The fixture
  (`lib/pulse/fixtures/events.jsonl`) is untouched and stays the seed /
  fallback; fixture and runtime events stay clearly separate.
- **The writer is the workflow operator — never PulseOS.** PulseOS gains no
  write path: no dashboard "emit" UI, no event-writing API route. It only
  *reads* the log.
- **The emitter** — `pulse-emit`: a tiny helper with a **hardcoded
  destination** that validates event fields against the schema (§4) and
  appends exactly **one** line. It refuses malformed events. It only appends —
  never edits or deletes a line, never writes any other path. **No network, no
  shell, no subprocess, no hooks, no plugins, no callbacks.**
- **Bounded** — the log is size/count capped or rotated; no unbounded growth.
- **One-directional** — `operator → pulse-emit → log → PulseOS reads`. Nothing
  consumes an event to produce another or to act.

## 4. Schema rules — events must be non-imperative (Codex required change #2)

Append-only and one-directional is **not enough**. If an event payload can say
"approved", "run X", "hand off to agent Y", and a consumer later treats it as
canonical, that is an authority/autonomy leak. So emitted events must be
**factual, retrospective, and non-imperative**, enforced by `pulse-emit`'s
validation:

- no command strings, no executable payloads;
- no arbitrary target/action fields;
- **no authorization semantics** — a `human.approval.required` event records
  that approval *was asked for*; it is **never itself an approval**. An
  `agent.handoff` event records that a handoff *happened*; it is never
  authority to act.
- no secrets, no credentials, no private note contents;
- no freeform "next step" intended for machine consumption;
- event ids and timestamps are **observational metadata only**.

An event describes what already happened. It never instructs.

## 5. Emission protocol

Emission is a **discipline, not automation** — the same shape as the existing
"update the Obsidian log after major work" rule. While doing a task the
operator emits at milestones (`task.created` → `gitnexus.analysis` →
`codex.plan.ready` → `agent.handoff` → `claude.execution.started` → `test.*` →
`memory.updated` → `task.completed`). Each emission is an **explicit, manual
operator step** — never a background process.

## 6. Safety invariants (binding — all must hold)

1. `pulse-emit` is **manually invoked by the operator** — never automatically.
2. It appends exactly **one** schema-valid JSONL event.
3. It writes **only** to `tools/dashboard/pulseos/.pulseos/events.jsonl`.
4. It has **no** network, shell, subprocess, hooks, plugins, or callbacks.
5. **PulseOS only reads** the log — no PulseOS write path of any kind.
6. Events are factual, retrospective, and non-imperative (§4).
7. Events cannot encode commands, tool calls, approvals-as-authority, next
   actions, routing instructions, or execution payloads.
8. The log is local, bounded, git-ignored, and explicitly non-authoritative.
9. **No daemon, watcher, scheduler, auto-emitter, or consumer-triggered
   emission** exists.
10. Fixture events remain the seed/fallback and stay clearly separate from
    runtime local events.

## 7. Must stay blocked / deferred (Codex)

Any PulseOS write path · a dashboard "emit event" UI · an event-writing API
route · any watcher / daemon / scheduler / background emitter · auto-emission
from reading files, git, task, or agent state · emit-on-consume behaviour ·
webhook / network sinks · event replay · event-driven execution · treating
`human.approval.required` (or similar) as an actual approval · using the log
as audit / compliance / memory / authorization · Phase 6 action-layer
implementation.

## 8. Slices — *if* approved

1. **Emitter only — DONE.** `scripts/pulse-emit.mjs` (hardcoded destination,
   schema + non-imperative validation, one-line append, count cap, no external
   effects); `.pulseos/` added to `.gitignore`; the governance record at
   `../governance/pulseos-telemetry-exception.md`. Tests in
   `scripts/pulse-emit.test.ts` (12) cover vocabulary parity, malformed
   rejection, non-imperative rejection, single-line append, cap, and path
   confinement. No dashboard ingestion in this slice.
2. **Ingestion — DONE** (`713bf86`). `resolveEventLog` + `PulseObserverSource`
   read `.pulseos/events.jsonl` with fixture fallback; the Observer renders
   real events; `eventSource` distinguishes local vs fixture. +6 tests.
3. **Protocol + proof — DONE.** `12-emission-protocol.md`; proof event
   `evt-2026-05-18T04:29:21Z-1` (`task.completed`) emitted via `pulse-emit`
   and verified end-to-end — `/api/observer` returned it as `eventSource:
   local`, `/observer` rendered it in the Live feed.

## 9. Open decisions for Parth — resolved

| # | Decision | Resolution |
|---|----------|------------|
| 1 | The §2 operator-local telemetry exception | **SIGNED 2026-05-18 by Parth** |
| 2 | Retention | **count cap — most-recent 2000 events** (`MAX_EVENTS` in `pulse-emit.mjs`) |
| 3 | `pulse-emit` location | **the `pulseos` package** — `scripts/pulse-emit.mjs`, to reuse the event vocabulary |

Log location is **resolved**: local + git-ignored (Codex — runtime logs must
never be committed). Emission is **resolved**: always an explicit manual
operator step, never semi-automated.

## 10. Codex review

The real Codex CLI review — including the §2 governance ruling — is recorded
in `codex-review-phase-3.md`. Codex critiques; Parth's signature on §2 and §9
is final. Implementation is a separate, explicitly-approved step.
