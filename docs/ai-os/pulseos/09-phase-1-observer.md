# PulseOS Phase 1 — "Observer" Prototype

The first build target: **PulseOS Observer** — a read-only orchestration
observer. It proves the Hub + Canvas + rails + strands + event model work
together, with **zero action surface**. Scope below is the Codex-reviewed
Phase 1 (verdict MODIFY → this is the narrowed version).

> **Not built this session.** Per the Codex review (schema-first, fixtures
> before UI) and the docs/design scope of this work, Phase 1 ships as: this
> spec + the event schema (`events/pulse-event.schema.json`) + seed fixtures
> (`events/sample-feed.jsonl`). The UI build is a separate, scoped session
> that implements exactly this doc — no more.

## Phase 1 scope — exactly these 10 things

1. **Local Hub state file** — `hub-state.json`: tasks, agents, rails, project
   graph, current session metadata.
2. **Append-only event log** — `events.jsonl`, JSONL, no mutation.
3. **Event schema validation** — validate the 15 event types; invalid events
   shown as `rejected/invalid`, never silently dropped or accepted.
4. **Read-only Canvas** — node graph (tasks/agents/tools/files; handoff/
   dependency/communication edges) derived from Hub state + event log.
5. **Append-only event feed UI** — chronological, filterable by task / rail /
   type / severity.
6. **Read-only transcript panels** — stored/mock transcript snippets; no PTY,
   no input box, no "continue", no shell bridge.
7. **Static strand checklists** — the 9 strands as read-only checklists; no
   "run strand" button, no executable bindings.
8. **Tool-audit page** — rails, allowed/disallowed capability, phase + safety
   gate status (renders `08-tool-audit.md`).
9. **Phone mock** — render `phone.report.sent` mock events only; no real
   send/receive, no approval capture.
10. **Seed/demo data** — enough fixture data to prove all of the above
    together (provided: `events/sample-feed.jsonl`).

## The single page

One route in the **PulseOS dashboard** (`:4317`) — `/observer`:

```
┌── PulseOS · Observer ─────────────── [P1] read-only · actions unavailable ─┐
│  ┌── graph (from hub-state.json) ──┐  ┌── event feed (events.jsonl) ─────┐ │
│  │  task centered · rails orbit    │  │  newest-first · filterable        │ │
│  └─────────────────────────────────┘  └───────────────────────────────────┘ │
│  ┌── task / session detail ────────┐  ┌── strand checklist ───────────────┐ │
│  │  selected node: status, events, │  │  steps: done ✓ current ▸ pending ▫ │ │
│  │  transcript snippet, obsidian   │  │  (static — no run button)         │ │
│  └─────────────────────────────────┘  └───────────────────────────────────┘ │
│  safety rail: P1 Observer · fixture data · no live collectors · no actions  │
└──────────────────────────────────────────────────────────────────────────────┘
```

The PulseCore node-graph is **embedded as the graph component** — not a second
app. Everything reads from the two local files; nothing writes.

## Implementation order (Codex-prescribed)

1. **Host** — add to the PulseOS dashboard (`:4317`). Do **not** create a new
   app. Reuse / embed PulseCore's graph component.
2. **Schema first** — a small local module: event/Hub-state types, a validator,
   and graph-derivation (events + state → nodes + edges). Stable before any UI.
3. **Fixtures only** — build against `events/sample-feed.jsonl` and a
   `hub-state.json` fixture. No subprocesses, no API calls, no file watchers.
4. **One vertical slice** — task list → graph → feed → detail panel, all from
   the same local data.
5. **Visible safety affordances** — persistent badges: `P1 Observer`,
   `read-only`, `fixture data`, `actions unavailable`.
6. **No runtime services** — no daemon, broker, queue, database, socket
   server, cron, or agent runner. Next.js reading local files is enough.
7. **PulseCore stays subordinate** — a graph component, not a rival product.
8. **Test the core** — unit-test event parsing, invalid-event handling, and
   node/edge derivation. Skip heavy UI tests early.
9. **Review every control** — any button/input must be explainable as
   local-UI-only. If it could affect the machine, it is out of phase.

## Suggested file plan (for the build session)

```
tools/dashboard/pulseos/
  app/observer/page.tsx           # the single Observer route
  lib/pulse/schema.ts             # event + hub-state types
  lib/pulse/validate.ts           # schema validation (pure)
  lib/pulse/derive.ts             # events + state -> graph nodes/edges
  lib/pulse/fixtures/             # hub-state.json + events.jsonl (from events/)
  components/observer/*           # feed, detail, strand-checklist panels
                                  # graph = embedded PulseCore component
```

## No-action-surface rules (binding — Codex review §4)

The Observer has **no action surface**. Specifically, none of the following
exists anywhere in Phase 1:

- No shell execution. No live PTY. No "run" / "retry" / "fix" / "deploy" /
  "commit" / "push" / "open PR" / "apply patch" button.
- No agent spawning; no Claude or Codex invocation from the UI.
- No git writes, file writes, repo mutation, package installs.
- No test / Docker / GitHub execution from the UI.
- No real phone send/receive; no approve-by-text that triggers anything.
- No hidden collector side effects; no event consumer that auto-triggers a
  producer.

Every button in Phase 1 is a local view control (filter, select, expand).

## Acceptance criteria

Phase 1 is done when, from fixture data alone:
- the graph renders the sample Helix task with correct node states and edges;
- the feed lists all 14 sample events, filterable;
- selecting a node shows its events + transcript snippet + Obsidian link;
- the strand checklist reflects the task's current step;
- an intentionally malformed event shows as `rejected/invalid`;
- the safety rail clearly reads `P1 Observer · read-only`;
- schema + derivation unit tests pass;
- no new runtime service was added.

## Explicitly out of Phase 1

Live collectors (→ P2) · real phone (→ P3) · approvals surface (→ P3,
Phase-6-gated) · one-click strands, PTY panels, autonomous runs (→ P4+,
Phase 6) · the Research and Local-LLM rails (→ P3).
