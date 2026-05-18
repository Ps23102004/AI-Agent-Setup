# MCP Server (skeleton) — `octogent-status`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

A read-only MCP bridge to Octogent — exposes the specialist terminal layer's
health, specialist inventory, and API status to agents.

## Safety boundary

- Read-only status only. Cannot create terminals, cannot start specialist
  sessions, cannot auto-start Octogent.
- Octogent specialist execution is **Phase 9** and gated behind the Phase 6
  Action-Layer Safety Model plus Octogent-specific sandbox rules.
- No terminal scrollback / transcript content is exposed to a browser.
- Localhost only. No secret access.
- First real (read-only) implementation: roadmap **Phase 2D / 9**.

## Planned tools (not yet implemented)

- `octogent-status.api` — Octogent API reachability on `:8787`.
- `octogent-status.terminals` — terminal counts by state.
- `octogent-status.tentacles` — tentacle (job-container) counts.

See `docs/ai-os/mcp-roadmap.md`, `docs/ai-os/ruflo-octogent-placement.md`, and
`manifest.stub.json`.
