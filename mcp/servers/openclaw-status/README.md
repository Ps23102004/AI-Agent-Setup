# MCP Server (skeleton) — `openclaw-status`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

A read-only MCP bridge to the Hermes (OpenClaw) gateway — exposes channel
inventory and gateway / session status to agents through MCP.

## Safety boundary

- Read-only. Channel and session **status only** — never send messages, never
  outbound IO.
- Hermes (OpenClaw) external IO (outbound/inbound messaging) is **Phase 10** and gated
  behind the Phase 6 Action-Layer Safety Model — not part of this server.
- Localhost only. The gateway token is read server-side at runtime and is
  never logged or exposed.
- First real (read-only) implementation: roadmap **Phase 2D / 10**.

## Planned tools (not yet implemented)

- `openclaw-status.gateway` — gateway connection state + version.
- `openclaw-status.channels` — channel inventory + running state.
- `openclaw-status.sessions` — active session counts.

See `docs/ai-os/mcp-roadmap.md` and `manifest.stub.json`.
