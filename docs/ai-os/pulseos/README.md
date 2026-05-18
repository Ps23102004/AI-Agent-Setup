# Parth PulseOS — Design

The design of **PulseOS**, the orchestration layer of Parth's AI OS: a live,
neural-style canvas where agents, tools, projects, and tasks are nodes and work
flows visibly between them. Inspired by 47 Industries' *Pulse* — **not a
clone**. Reviewed by the real Codex CLI (verdict **MODIFY**, all changes
applied — `codex-review.md`).

## Read in order

| Doc | Covers |
|-----|--------|
| `01-architecture.md` | The 47-Pulse → PulseOS concept map; the layer; phasing; safety model |
| `02-pulse-hub.md` | The Hub — single source of truth (tasks, registry, state, approvals) |
| `03-neuralos-dashboard.md` | The Canvas — node graph, live feed, read-only session panels |
| `04-agent-rails.md` | The 9 rails — scoped lanes for each agent/tool |
| `05-strand-templates.md` | The 9 strands — reusable workflow checklists |
| `06-event-schema.md` | The 15 event types + the append-only event log |
| `07-phone-reporting.md` | OpenClaw/iMessage reporting + the setup/fix checklist |
| `08-tool-audit.md` | Current state of every tool, classified |
| `09-phase-1-observer.md` | The Phase 1 "Observer" prototype scope + build plan |
| `codex-review.md` | The real Codex CLI architecture review |
| `events/` | `pulse-event.schema.json` + `sample-feed.jsonl` fixtures |

## Status

**Design + schema + fixtures.** No runtime code was added. The PulseOS
(`:4317`) and PulseCore (`:4318`) dashboards already exist and stay read-only;
this design *unifies and extends* them — Phase 1 makes PulseOS the single host
with PulseCore embedded as the graph component.

## The one rule

PulseOS **observes** — it does not act. Phase 1–2 are read-only; the action
layer (one-click strands, PTY panels, live phone approvals, autonomous runs)
stays behind the **Phase 6 Action-Layer Safety Model**, which is design-only
and unsigned (`../phase-6-action-layer-design.md`). The Codex gate and Parth's
approval are never bypassed.

## Next step

A separate scoped build session implements `09-phase-1-observer.md` exactly —
schema-first, fixture data only, inside `tools/dashboard/pulseos`, no new
runtime services.
