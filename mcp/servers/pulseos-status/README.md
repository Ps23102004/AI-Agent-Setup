# MCP Server (skeleton) — `pulseos-status`

**Status: planned · skeleton only · not runnable.** Phase 2C catalogs this
server; the directory holds `README.md` + `manifest.stub.json` only. There is
no server code.

## Purpose

A read-only MCP bridge to the PulseOS monitoring dashboard — exposes the
AI-OS health snapshot (agent states, host metrics) to agents through MCP.

## Safety boundary

- Read-only. Health / status only — no actions, no mutation.
- Localhost only. No secret access.
- First real (read-only) implementation: roadmap **Phase 2D**.

## Planned tools (not yet implemented)

- `pulseos-status.status` — PulseOS reachability + per-agent health snapshot
  + host metrics.

See `../../README.md`, `../../registry.json`, and `manifest.stub.json`.
