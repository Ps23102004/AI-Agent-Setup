# MCP Server (skeleton) — `pulsecore-status`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

A read-only MCP bridge to PulseCore — exposes the live orchestration graph and
node status to agents through MCP.

## Safety boundary

- Read-only. PulseCore stays a read-only visualization; this server exposes
  state, never actions.
- No execution paths. No buttons. No subprocess dispatch.
- Localhost only. No secret access.
- First real (read-only) implementation: roadmap **Phase 2D**.
- PulseCore action capability is gated behind the Phase 6 Action-Layer Safety
  Model and is not part of this server.

## Planned tools (not yet implemented)

- `pulsecore-status.graph` — current orchestration graph (nodes + edges).
- `pulsecore-status.node` — status detail for one node.

See `docs/ai-os/mcp-roadmap.md` and `manifest.stub.json`.
