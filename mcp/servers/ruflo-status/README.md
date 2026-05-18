# MCP Server (skeleton) — `ruflo-status`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

A read-only MCP bridge to RuFlo — exposes the parallel/swarm layer's on-disk
telemetry (daemon state, task records, worker status) to agents.

## Safety boundary

- Read-only file telemetry. Cannot spawn workers, cannot dispatch jobs.
- RuFlo governed execution is **Phase 8** and gated behind the Phase 6
  Action-Layer Safety Model — not part of this server.
- Localhost only. No secret access.
- First real (read-only) implementation: roadmap **Phase 2D / 8**.

## Planned tools (not yet implemented)

- `ruflo-status.daemon` — RuFlo daemon running state.
- `ruflo-status.tasks` — task-record counts by status.
- `ruflo-status.agents` — swarm agent-record counts.

See `docs/ai-os/mcp-roadmap.md`, `docs/ai-os/ruflo-octogent-placement.md`, and
`manifest.stub.json`.
