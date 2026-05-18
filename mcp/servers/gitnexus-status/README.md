# MCP Server (skeleton) — `gitnexus-status`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

A read-only MCP bridge to the GitNexus code graph — exposes index status,
symbol context, and impact analysis to agents through MCP.

## Safety boundary

- Read-only. No writes, no mutation, no code execution.
- Localhost only. No secret access.
- First real (read-only) implementation: roadmap **Phase 2D**.
- Action capability: not planned for this server.

## Planned tools (not yet implemented)

- `gitnexus-status.index` — index freshness + symbol / relation counts.
- `gitnexus-status.query` — execution-flow query for a concept.
- `gitnexus-status.context` — callers / callees / processes for a symbol.
- `gitnexus-status.impact` — blast-radius for a symbol.

See `docs/ai-os/mcp-roadmap.md` and `manifest.stub.json`.
