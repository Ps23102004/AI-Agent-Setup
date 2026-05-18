# PulseOS Phase 2 — Real Read-Only Signals

Phase 2 wires the Observer to **real, read-only data** — honestly. It is
**narrower than "wire event collectors" first sounded**: the Codex review
established that collector outputs are *infrastructure signals*, not task
`PulseEvent`s, so most of the originally-imagined "event collectors" do not
survive review.

- **Builds on:** the Phase 1 Observer (`09-phase-1-observer.md`).
- **Reviewed:** real Codex CLI — verdict **MODIFY**; the 5 required changes are
  applied here (`codex-review-phase-2.md`).
- **Status:** plan; Slice 1 implemented (see §5).

## 1. The boundary — events vs signals (Codex required change #3)

There is **one boundary**, and Phase 2 must not blur it:

| | **`PulseEvent`** | **Infrastructure signal** |
|---|---|---|
| What it is | A task / workflow fact | A tool/host fact |
| Has a `task_id`? | Yes — always | No |
| Examples | `task.created`, `codex.plan.ready`, `agent.handoff` | "GitNexus index re-built", "RuFlo daemon up", "host CPU 40%" |
| Source | The workflow *emits* it (a write) | A read-only collector *observes* it |

A collector **observes**; it never invents a task event. "The `.gitnexus`
index was rebuilt" is **not** a `gitnexus.analysis` PulseEvent — that event
needs a `target`, a `risk`, an `affected_count`, and a task. "A file path
changed" (`fs.watch`) is **not** a task's `file.touched` — it has no task.

So Phase 2 does **not** turn collector signals into PulseEvents. The task
timeline stays the curated fixture until a workflow *emitter* exists (§6).

## 2. What Phase 2 honestly delivers

| Slice | Delivers | Honest? |
|-------|----------|---------|
| **1 — source seam** | A `PulseObserverSource` + read-only `GET /api/observer`; the Observer's data flows through one seam instead of a hard-coded file read | Yes — pure plumbing, behaviour-neutral |
| **2 — real liveness** | Real `online / degraded / offline / dormant` on Hub agent/tool nodes, from the existing `/api/status` read-only collectors | Yes — liveness is node *state*, not a task event |
| **3 — signals strip** *(optional)* | A separate, clearly-labelled "infrastructure signals" panel (GitNexus index freshness, RuFlo daemon, OpenClaw gateway) — **not** the event feed, **not** PulseEvents | Yes — only if visibly separated from PulseEvents |

That is the whole of Phase 2. Liveness and signals are honestly collectable
because they carry no task claim. Everything task-shaped is deferred (§6).

## 3. Delivery — in-memory live overlay, non-authoritative (Codex #2, #5)

- A server-side **`PulseObserverSource`** is the single seam for the Observer's
  data. In Slice 1 it just loads the fixture; in Slice 2 it merges real
  liveness onto the Hub.
- **`GET /api/observer`** exposes it — **GET only**, `dynamic = "force-dynamic"`,
  no caching, same-origin/local dashboard only, no query-driven file paths, no
  secrets, bounded payload. It is **read-only**: no `POST/PUT/DELETE`, no
  mutation, no collector bootstrap in Slice 1.
- The in-memory overlay is explicitly **non-authoritative**: it is lost on
  restart, is per-process (Next dev/HMR can duplicate state), and must never be
  treated as an audit log. The **fixture is the authoritative fallback** — with
  no live data, the Observer renders exactly as Phase 1.
- Collectors **never write `events.jsonl`** or any file. Writing a log would
  make a collector a writer and muddy the (future) audit log.

## 4. If a file watcher is ever added (deferred — Codex #4)

`fs.watch` is read-only but not automatically safe. A watcher returns only in a
later phase, and only bounded: an explicit **dir allowlist**; **ignore**
`.git`, `.gitnexus`, `node_modules`, `.next`, build output, logs, lock/temp
files; **debounced**; a **capped** event buffer; no recursive-watch explosion;
**no file content reads**; a single **singleton** lifecycle (started once, not
per-route). Until then there is no watcher.

## 5. Implementation slices

1. **Source seam — implemented.** `lib/server/observer-source.ts`
   (`PulseObserverSource`) + `app/api/observer/route.ts` (`GET`,
   `force-dynamic`). `app/observer/page.tsx` reads the source module instead of
   inline `fs`. Behaviour-neutral; no collectors started. *(This is Codex's
   "smallest genuinely safe first slice".)*
2. **Real liveness** — `PulseObserverSource` merges `/api/status` collector
   snapshots into Hub agent/tool `liveness`. Reuse existing collectors; no new
   ones. Needs approval to proceed.
3. **Signals strip** *(optional)* — a separate panel for infrastructure
   signals, visibly not-an-event-feed.

Each slice is independently committable and leaves the Observer working.

## 6. Deferred — needs its own phase + Codex review

- **The workflow event-emitter** — making `task.created` / `codex.plan.ready` /
  `agent.handoff` real means the workflow *logs* a `PulseEvent` when it acts.
  That is a **write**, not collection. Deferred.
- **`gitnexus.analysis` / `file.touched` / `test.*` as PulseEvents** — these
  need real task correlation (which task ran the analysis / touched the file /
  ran the tests). Without it they are signals, not events. Deferred with the
  emitter.
- **The `fs.watch` file collector** — deferred (§4).

## 7. Phase 2 excludes (stays blocked)

The Phone / Research / Local-LLM rails · one-click strands · PTY · the workflow
event-emitter · any subprocess (`git`/`npm`/shell) · any file write · any
inferred task/agent lifecycle event · any action surface. The action layer
stays Phase-6-gated.

## 8. Safety & acceptance

- Read-only: no subprocess, no file writes, no mutation; `/api/observer` is
  GET-only and `force-dynamic`; fail-closed.
- Fixture fallback proven: with no live data the Observer renders as Phase 1.
- `next build` clean; `npm test` green (the Phase 1 28 tests still pass).
- No action surface added; every control stays a local view control.
- No PulseEvent is ever synthesised from a signal — the §1 boundary holds.
