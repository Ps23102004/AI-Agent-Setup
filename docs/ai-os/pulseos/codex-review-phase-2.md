# PulseOS Phase 2 — Codex CLI Architecture Review

A real Codex CLI review of the Phase 2 plan (`10-phase-2-collectors.md`).
**Not simulated.**

- **Command:** `codex -m gpt-5.5 -c model_reasoning_effort=high exec "<prompt>"`
- **Codex:** `OpenAI Codex v0.130.0`, model `gpt-5.5`, reasoning effort high,
  exit 0. Codex read the repo (Phase 1 code + docs) during the review.
- **Date:** 2026-05-17

## Verdict — **MODIFY**

Codex found the plan "directionally right" but **over-claimed what is
collectable**. The required changes reshaped Phase 2 from "wire event
collectors" to "wire a source seam + real liveness".

### The core correction

> "`gitnexus.analysis` is not safely collectable from `meta.json indexedAt`;
> that proves re-indexing, not task-scoped impact analysis … `file.touched`
> from `fs.watch` proves a path changed, not that a task read/edited/created
> it. Treat both as raw observer signals unless they can be tied honestly to a
> task."

`PulseEvent`s are **task/workflow** events; collector outputs are
**infrastructure signals**. They are not interchangeable. This is now the
governing boundary (`10-phase-2-collectors.md` §1).

### Required changes (all applied)

1. Do not emit `gitnexus.analysis` from `indexedAt` alone — it is a GitNexus
   index/liveness *signal*, not a task event.
2. Do not emit `file.touched` from raw `fs.watch` — without task correlation it
   is a non-Pulse raw signal; defer it.
3. Define one boundary: `PulseEvent`s are task/workflow events; collector
   outputs are infrastructure signals unless proven task-mappable.
4. Add explicit watcher allowlist/denylist, debounce, cap, and singleton
   lifecycle requirements (the watcher itself is deferred).
5. First slice must be API wiring over the current fixture only — no collector
   startup.

### Key answers (condensed)

- **Delivery:** in-memory `PulseObserverSource` + `GET /api/observer` is the
  right default; do **not** append to `events.jsonl` (that makes collectors
  writers and muddies the audit log). The in-memory overlay is acceptable only
  as an explicit **"live overlay, non-authoritative"** — restart loss, per-
  process/HMR duplication, and seq/id collisions are real risks.
- **`fs.watch`:** read-only but "not automatically safe enough" — acceptable
  later only if bounded (allowlist; ignore `.git`/`.gitnexus`/`node_modules`/
  build/logs/locks; debounced; capped; no content reads; singleton).
- **Smallest safe first slice:** `PulseObserverSource` + `GET /api/observer`
  returning exactly the current fixture-derived payload, `force-dynamic`, GET
  only, **no collector bootstrap**, no behaviour change except the Observer
  reads the seam.
- **Must stay blocked:** the workflow event-emitter, action surface, PTY,
  one-click strands, phone, subprocesses (`git`/`npm`/shell), writes to
  fixture/log files, autonomous test execution, memory/Obsidian writes, and any
  *inferred* agent/task lifecycle event.
- **Attack surface:** a GET route is low-risk but still expands observable
  surface — it can leak local paths, host/tool health, task names, logs. Keep
  it same-origin/local, GET-only, no query-driven file paths, no cache
  persistence, no secrets, bounded payload.
- **Chaos points:** mapping infra signals into task events without task
  identity; an unnamed third "signal" model; collectors started from multiple
  routes; unbounded watchers; treating liveness as workflow progress; a
  test-log collector becoming an implicit test runner; inventing `task_id` /
  `seq` / payload fields.

## How the plan incorporates the review

| Codex change | Applied in `10-phase-2-collectors.md` |
|--------------|----------------------------------------|
| 1 — no `gitnexus.analysis` from `indexedAt` | §1, §6 — it is a signal; deferred as an event |
| 2 — no `file.touched` from `fs.watch` | §1, §4, §6 — watcher + the event deferred |
| 3 — one boundary (events vs signals) | §1 — the explicit events-vs-signals table |
| 4 — bounded-watcher requirements | §4 — allowlist/ignore/debounce/cap/singleton |
| 5 — first slice = API over fixture only | §3, §5 — Slice 1, no collector bootstrap |

Phase 2 is now Slices 1–2 (+ optional 3); the event-collectors are deferred to
a future phase with the workflow emitter.

## Governance note

Codex reviewed architecture and scope. Any move to the deferred work (the
workflow emitter, real event collectors, the file watcher) needs its own plan
+ Codex review, and the action layer stays behind the Phase 6 gate. Codex
critiques; Parth's sign-off is final.
