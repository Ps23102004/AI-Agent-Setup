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
| `10-phase-2-collectors.md` | Phase 2 — real liveness + infrastructure signals |
| `11-phase-3-event-emitter.md` | Phase 3 — `pulse-emit` workflow event emitter |
| `12-emission-protocol.md` | The manual emission protocol for `pulse-emit` |
| `13-next-session-roadmap.md` | Handoff runbook for Phases 4–8 |
| `14-phase-4-session-ledger.md` | Phase 4 — the session ledger / current-run view |
| `15-phase-5-memory-links.md` | Phase 5 — Obsidian memory links / logging discipline |
| `16-phase-6-protocol-hardening.md` | Phase 6 — protocol hardening (safe read-only slice) |
| `17-phase-7-tool-inventory.md` | Phase 7 — read-only tool-inventory expansion (Octogent signal) |
| `18-phase-8-advisory-visibility.md` | Phase 8 — research / local-LLM advisory visibility |
| `19-phases-9-12-roadmap.md` | Phases 9–12 connected roadmap — notification → approval → action layer |
| `20-phase-9-notification-only.md` | Phase 9 — notification-only readiness layer (mock notifier, dry-run CLI) |
| `21-phase-10-12-boundaries.md` | Phases 10–12 spec — approval capture + controlled-action boundaries |
| `22-phase-10-approval-capture.md` | Phase 10 — approval capture ledger (ApprovalIntent, CLI, queue panel) |
| `23-phase-11-action-gateway-design.md` | Phase 11 — controlled action gateway design (ActionRequest/Result, allowlist registry) |
| `24-phase-12-safe-execution-prototype.md` | Phase 12 — safe action execution prototype (gateway executor, 3 no-op demo actions) |
| `25-phase-1-12-checkpoint.md` | Phase 1–12 stable checkpoint — architecture, capabilities, risks, rollback |
| `26-final-safe-checkpoint.md` | Final safe checkpoint & readiness review — complete vs mock vs blocked, next real phase |
| `27-phase-13-notification-transport.md` | Phase 13 — dry-run notification transport + readiness panel |
| `28-phase-14-ai-council-runtime.md` | Phase 14 — AI Council runtime prototype (record-and-display) |
| `29-provider-credentials.md` | How the Tier-3 web provider API keys are supplied (env-only, no secrets) |
| `30-provider-rails.md` | The registered local + web provider rails + the routing matrix |
| `codex-review*.md` | The real Codex CLI architecture + roadmap reviews |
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
