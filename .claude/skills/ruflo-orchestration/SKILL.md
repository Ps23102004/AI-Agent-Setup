---
name: ruflo-orchestration
description: Placement and safety protocol for RuFlo — the parallel/swarm execution layer. Read-only telemetry first; execution is deeply gated.
---

# RuFlo Orchestration

RuFlo is the parallel / swarm execution layer. It is currently **dormant**.
This skill defines how and when it is integrated.

## Staged integration

1. **Read-only telemetry** (Phase 8, after read-only MCP) — inspect RuFlo
   config, jobs, file telemetry, and worker status. Cannot spawn workers.
2. **Governed execution** (after Phase 6 + 7) — approved parallel jobs only,
   with per-worker scopes, audit IDs, and a kill switch.

## Rules

- RuFlo must not be enabled before the Action-Layer Safety Model (Phase 6)
  exists — approval, audit log, scoping, rollback, kill switch.
- First integration is status / read-only. No worker spawning in early phases.
- See `docs/ai-os/ruflo-octogent-placement.md`.
