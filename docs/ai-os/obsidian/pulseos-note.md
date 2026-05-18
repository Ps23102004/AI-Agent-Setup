---
title: PulseOS — AI OS Orchestration Layer
type: note
created: 2026-05-18
tags: [ai-setup, pulseos, dashboard, observability]
---

# PulseOS — AI OS Orchestration Layer

PulseOS is the **orchestration / observability layer** of the AI OS — a live,
neural-style canvas where agents, tools, projects, and tasks are nodes and work
flows visibly between them. Inspired by 47 Industries' *Pulse* — **not a
clone**: it keeps the orchestration structure and drops the agency/growth
product features and the "conscious AI" framing.

> **Read-only / advisory.** PulseOS observes; it does not act. No action
> buttons, no shell, no autonomous loops. The action layer stays behind the
> [[AI-OS Phase 6 - Action-Layer Safety Model Design]] human gate.

Full design + build docs live in the repo: `docs/ai-os/pulseos/`.

## Architecture

- **Hub** — the single source of truth: tasks, agent registry, shared state,
  the event log, project graph, approvals.
- **Canvas** — the node graph: nodes = agents/tools/projects/tasks/files;
  edges = handoff / dependency / communication.
- **9 Rails** — scoped lanes: Codex · Claude · GitNexus · Research · Local-LLM
  · Memory · Phone · Dashboard · Validation.
- **9 Strands** — reusable workflow checklists (Helix task, AI-OS feature
  build, GitNexus-first coding, Codex plan-review, …).
- **15-type event schema** — `task.created`, `codex.plan.ready`,
  `agent.handoff`, `test.passed`, `task.completed`, … an append-only feed.

Two runtime surfaces exist and were unified under one host: the **PulseOS
dashboard** (`:4317`, the host) with the **PulseCore** graph embedded.

## Built so far — Phases 1–3 (all complete, 2026-05-18)

| Phase | Delivered |
|-------|-----------|
| **1 — Observer** | Read-only `/observer` route: node graph, live event feed, strand checklist, detail panel, rail audit. Fixture data. |
| **2 — Real read-only data** | `PulseObserverSource` + `GET /api/observer`; real one-shot tool **liveness** on nodes; an infrastructure-**signals** strip (GitNexus index, RuFlo daemon, OpenClaw gateway, CLIs). |
| **3 — Workflow event emitter** | `pulse-emit` appends real events to a local log; the Observer ingests it; an emission protocol. First write in the PulseOS line, under a signed governance exception. Proof event `evt-2026-05-18T04:29:21Z-1` verified end-to-end. |

Each phase was reviewed by the **real Codex CLI** (`gpt-5.5`) — three reviews,
all verdict **MODIFY**, all required changes incorporated.

## Next — remaining roadmap

A fourth real Codex CLI review planned the **remaining roadmap** (PulseOS build
Phases 4–13+). **Phases 4–8 are safe to implement now**, in order — Session
Ledger · Obsidian Memory Links · Protocol Hardening · Read-Only Tool Inventory ·
Research/Local-LLM Advisory Visibility — all read-only / advisory. Phase 9
(phone, notification-only) needs a fresh Parth approval; Phases 11–12 are the
human-gated action layer and stay **blocked**. Full handoff:
[[PulseOS Next Session Roadmap]].

## Governance

- Phase 3's event emitter is the first *write*. It is authorised by a narrow,
  signed **operator-local telemetry exception** — `docs/ai-os/governance/
  pulseos-telemetry-exception.md`. PulseOS itself still never writes; only the
  operator's `pulse-emit` appends, and only non-imperative, factual events.
- Events **describe, never instruct** — a `human.approval.required` event is
  not an approval; an `agent.handoff` event is not authority.

## Safety posture — what is deliberately absent

No action buttons · no shell / subprocess from the app · no `fs.watch` · no
WebSockets · no daemons · no autonomous loops · no phone/iMessage reporting ·
no action gateway. The [[AI-OS Phase 6 - Action-Layer Safety Model Design]]
remains design-only and unsigned; the AI OS stays read-only / advisory.

## Run it

```
cd tools/dashboard/pulseos && npm run dev
```
→ <http://localhost:4317/observer>. 51 unit tests; `next build` clean.

## Commits (branch `main`)

`bf274f2` design · `d2d8823` Phase 1 · `eec9219` / `618afb7` / `40747b4`
Phase 2 · `29568bd` Phase 3 plan · `9f1d3e3` / `713bf86` / `5d39916` Phase 3 ·
`ece9ae2` Obsidian record. 5 commits unpushed (`29568bd`…`ece9ae2`).

## Related

- [[PulseOS Next Session Roadmap]] — the remaining-roadmap handoff
- [[00 - AI Operating System Hub]]
- [[01 - Tool Roadmap]]
- [[AI-OS Curated Workflow Upgrade]]
- [[AI-OS Phase 6 - Action-Layer Safety Model Design]]
- [[04 - Installation Log]]
- Repo: `docs/ai-os/pulseos/` (design 01–12 + Codex reviews) ·
  `docs/ai-os/active-workflow-index.md`
