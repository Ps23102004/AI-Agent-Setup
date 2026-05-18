# RuFlo & Octogent — Placement in the AI OS

RuFlo and Octogent are the orchestration-layer tools. Both are **vendored and
dormant** today. This document defines where each fits and when each becomes
safe to use.

## RuFlo — parallel / swarm execution

**What it is:** a parallel/swarm execution substrate — runs multiple agent
workers concurrently. Vendored at `tools/orchestration/ruflo`. It has **no
runtime API**; its telemetry is on-disk (`.claude-flow/`, `.swarm/`).

**Current state:** dormant — not initialized, no daemon running.

**When it becomes useful:**

- **Phase 8 — read-only:** PulseCore / MCP read RuFlo file telemetry — daemon
  state, task records, worker status. Cannot spawn workers.
- **After Phase 6 + 7 — governed execution:** approved parallel jobs run
  through the action-layer safety model, with per-worker scope tokens and audit
  IDs. One RuFlo job maps to a unit of approved work.

RuFlo is genuinely useful once there is real parallel work to dispatch **and**
the safety model exists — not before.

## Octogent — specialist terminal / coordination layer

**What it is:** a specialist terminal layer — each "terminal" is a PTY agent
session; "tentacles" are scoped job containers. Vendored at
`tools/orchestration/octogent-dashboard`. It **has** an HTTP + WebSocket API on
`:8787` when started, but is dormant (needs `pnpm install` + native build).

**Note:** Octogent has no built-in specialist-role taxonomy (frontend / backend
/ UX / testing / docs). A specialist-role overlay, if wanted, is an AI-OS layer
mapped onto Octogent tentacles — a later-phase design choice, not an Octogent
feature.

**When it becomes useful:**

- **Phase 9 — read-only:** read Octogent status — health, terminal counts,
  tentacle counts, API reachability. No auto-start.
- **After Phase 6 + 7 — specialist sessions:** approved, scoped,
  transcript-logged, timed-out specialist sessions.

## Why both stay read-only first

Both tools can execute real work — RuFlo spawns workers, Octogent spawns
terminals. That is exactly why neither is enabled before the **Phase 6
Action-Layer Safety Model** (approval, audit log, scope tokens, kill switch,
rollback). First integration for each is status / read-only (Phase 8 / 9, after
read-only MCP); execution is deferred behind Phase 6 + 7.

See `all-phase-roadmap.md` Phases 8–9 and the `.claude/skills/ruflo-orchestration`
and `.claude/skills/octogent-dashboard` skills.
