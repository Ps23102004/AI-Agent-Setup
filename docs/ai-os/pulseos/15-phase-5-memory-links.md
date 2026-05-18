# PulseOS Phase 5 — Obsidian Memory Links / Logging Discipline

Phase 5 makes the AI-OS **"update Obsidian after major work"** discipline
observable. The Observer now shows, per run, the linked Obsidian note and
whether the work was actually logged — and carries the manual logging
checklist as reference.

- **Builds on:** Phase 4 (session ledger) — same pure-derivation + read-only
  panel shape.
- **Approval of record:** the Codex CLI remaining-roadmap review
  (`codex-review-remaining-roadmap.md`) — Phase 5 is approved as safe now,
  *"if read-only or operator-applied. No automatic vault writes."*
- **Status:** **Phase 5 COMPLETE — 2026-05-18.** Slices 1–3 implemented,
  tested, committed.
- **Date:** 2026-05-18.

## 1. The gap

The AI-OS logging rule (`.claude/CLAUDE.md`) says: after major work, append to
the install log and update the project journal. Phase 3 added a
`memory.updated` event type, but nothing surfaced *whether the discipline was
followed*. A run could finish with no memory log and the Observer would not
show it.

## 2. `deriveMemoryLinks` — pure derivation

`deriveMemoryLinks(hub, events)` (`lib/pulse/derive.ts`) is pure — Hub state +
the event log in, one `MemoryLink[]` out, no I/O. Per distinct `task_id` it
derives:

- `note` — the Hub task's linked Obsidian note (relative vault path), or `null`.
- `memoryEventCount` / `lastMemoryTs` — `memory.updated` events for the task.
- `status`:
  - **`logged`** — at least one `memory.updated` event was recorded.
  - **`missing`** — the run is finished (`done`/`failed`) but nothing was
    logged. Logging was expected; it did not happen.
  - **`pending`** — the run is still active; a memory log is not yet expected.

Entries sort **missing-first** (needs attention), then pending, then logged.

This makes the discipline *observable* — it does not enforce it. PulseOS never
writes the vault and never emits the `memory.updated` event on the operator's
behalf; that stays a manual `pulse-emit` step.

## 3. The memory-links panel

`components/observer/memory-links.tsx` renders below the infrastructure-signals
strip: one row per run (title, status pill, note path or "no linked note",
event count + last-logged time, and a "logging expected — not recorded" note
for `missing`). It also shows the **logging-discipline checklist** — the
manual `.claude/CLAUDE.md` steps as static reference.

`Observer` computes `deriveMemoryLinks(hub, events)` internally; its prop
signature is unchanged, so `ObserverPage` is unaffected (GitNexus impact: LOW,
0 affected processes). Pure display — no vault write, no "log it now" button,
no executable checklist step.

## 4. Safety invariants (binding — all hold)

1. `deriveMemoryLinks` is **pure** — no I/O, no filesystem, no network.
2. **No automatic vault writes.** PulseOS reads no note contents and writes no
   note. The memory panel shows status only.
3. **No new write path / no new route.** The panel reads the existing
   read-only `/api/observer` payload.
4. PulseOS **never emits `memory.updated`** — emission stays a manual operator
   `pulse-emit` step (`12-emission-protocol.md`).
5. The logging checklist is **operator discipline** — no executable binding,
   no run control.
6. No daemon, watcher, scheduler, WebSocket, or autonomous loop is added.

## 5. Slices

1. **Derivation — DONE** (`61e5cd2`). `MemoryLink` / `MemoryLogStatus` in
   `schema.ts`; `deriveMemoryLinks` in `derive.ts`; +6 vitest tests (logged,
   missing, pending, ordering, event count, empty). The synthetic-event test
   helper was hoisted to module scope.
2. **Observer panel — DONE** (`a8939eb`). `MemoryLinks` component wired into
   `Observer`; verified on `:4317` with no console errors.
3. **Docs — DONE.** This document.

## 6. Tests / build

`npm test` — 64 passing (was 58; +6 for `deriveMemoryLinks`). `npm run build`
clean. GitNexus `detect_changes` before each commit: LOW risk, 0 affected
processes.

## 7. What Phase 5 does NOT do

No vault writes, no automatic logging, no `memory.updated` emission by PulseOS,
no note-content reads, no action button, no watcher/daemon. Next safe slice:
**Phase 6 — Protocol Hardening** (`codex-review-remaining-roadmap.md`) — a safe
read-only slice, *not* the Phase-6 action layer.
