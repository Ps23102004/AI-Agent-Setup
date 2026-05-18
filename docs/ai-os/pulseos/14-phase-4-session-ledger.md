# PulseOS Phase 4 — Session Ledger / Current Run View

Phase 4 makes the Observer answer one question at a glance: **"what is each
PulseOS run doing right now?"** It groups the append-only event log by
`task_id` into a per-run ledger and renders it as a read-only panel.

- **Builds on:** Phase 1 (Observer) + Phase 2 (real liveness/signals) + Phase 3
  (`pulse-emit` → `.pulseos/events.jsonl` → Observer ingestion).
- **Approval of record:** the real Codex CLI remaining-roadmap review
  (`codex-review-remaining-roadmap.md`) — Phase 4 is approved as a safe,
  read-only observability slice.
- **Status:** **Phase 4 COMPLETE — 2026-05-18.** Slices 1–3 implemented,
  tested, and committed.
- **Date:** 2026-05-18.

## 1. The gap

Phase 3 made the event feed real, but the feed is a flat, newest-first stream.
With more than one run in the log, "which runs are active, and where is each
one?" takes manual reading. The node graph centres on the first Hub task only.
Nothing summarised a *run* — its current state, its position in its strand, or
gaps in its event log.

## 2. The session ledger — pure derivation

`deriveSessionLedger(hub, events)` (`lib/pulse/derive.ts`) is a pure function —
Hub state + the event log in, one `SessionLedgerEntry[]` out, no I/O. It:

- Groups events by `task_id`, keeping **every distinct id seen in the log**.
- For each run derives, from the same append-only log: `status`
  (`deriveTaskStatus`), event count, first/last timestamps, the most-recent
  event (type + summary), the `currentRail` (rail of that event), the matched
  strand (`strandForProject`), and step progress (`deriveStrandProgress`).
- A run whose `task_id` is **absent from the Hub registry** still gets an entry,
  flagged `registered: false` — the ledger never hides a real run.
- Entries are ordered **active-runs-first** (anything not `done`/`failed`), then
  by most-recent activity.

The ledger stores nothing. Like task status, it is always a function of the
log — recomputed per render.

## 3. Missing checkpoints

`deriveStrandProgress` already marks a step `done` when a *later* step is done
(a run can skip ahead). Phase 4 surfaces the consequence: a
`missingCheckpoints` list — strand steps the run has effectively passed (their
step is `done`) but **whose own marking event was never emitted**.

This is a **log-quality signal, not an action item**. It says "the run reached
this far but skipped emitting `gitnexus.analysis`" — a gap in emission
discipline (`12-emission-protocol.md`), nothing executable. PulseOS reports it;
it never fills it.

## 4. The Observer panel

`components/observer/session-ledger.tsx` renders the ledger directly under the
safety rail — one row per run: title, derived status pill, project, current
rail, strand step progress, event count, last event, and (when non-empty) an
amber callout listing missing checkpoints. An `unregistered task` marker shows
when a run is not in the Hub registry.

`Observer` computes `deriveSessionLedger(hub, events)` internally; its prop
signature is unchanged, so `ObserverPage` is unaffected (GitNexus impact: LOW,
0 affected processes). The panel is **pure display** — no run controls, no
"resume", no executable checkpoint. It reads the same `/api/observer` payload;
no new route, no new write path.

## 5. Safety invariants (binding — all hold)

1. `deriveSessionLedger` is **pure** — no I/O, no filesystem, no network.
2. **No new write path.** `pulse-emit` stays the only writer and stays manual.
3. **No new route.** The panel reads the existing read-only `/api/observer`.
4. The panel has **no action surface** — no buttons beyond none; nothing a
   click can trigger on the machine.
5. A missing checkpoint is **descriptive** — PulseOS never emits, fills, or
   acts on it.
6. No daemon, watcher, scheduler, WebSocket, or autonomous loop is added.

## 6. Slices

1. **Derivation — DONE** (`1e77323`). `SessionLedgerEntry` in `schema.ts`;
   `deriveSessionLedger` in `derive.ts`; +7 vitest tests (fixture run,
   registered identity, current-position, unregistered run, missing
   checkpoint, active-first ordering, empty log).
2. **Observer panel — DONE** (`b3b9d44`). `SessionLedger` component wired into
   `Observer` under the safety rail; verified on `:4317` with no new console
   errors.
3. **Docs — DONE.** This document.

## 7. Tests / build

`npm test` — 58 passing (was 51; +7 for `deriveSessionLedger`). `npm run build`
clean. GitNexus `detect_changes` before each commit: LOW risk, 0 affected
processes.

## 8. What Phase 4 does NOT do

No phone/notification, no approval capture, no action button, no watcher or
daemon, no autonomous loop. The action layer stays behind the Phase-6
Action-Layer Safety Model (Codex PulseOS Phase 11/12). Next safe slice:
**Phase 5 — Obsidian Memory Links / Logging Discipline**
(`codex-review-remaining-roadmap.md`).
