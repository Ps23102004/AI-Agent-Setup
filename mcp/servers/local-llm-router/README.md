# MCP Server (skeleton) — `local-llm-router`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

An MCP bridge to the local Ollama stack — model inventory first, and later
risk-routed delegation of bounded advisory tasks.

## Safety boundary

- Phase 2D scope is **read-only**: model inventory only.
- Delegation / routing of tasks to local models is **Phase 4** — advisory
  output only, always reviewed by Claude or Codex before anything is applied.
- Local models never receive tool authority, never call shell, never act.
- No subprocess or model execution from this skeleton.
- Localhost only. No secret access.

## Planned tools (not yet implemented)

- `local-llm-router.models` — list installed Ollama models (read-only).
- `local-llm-router.route` — *(Phase 4)* route a bounded advisory task to a
  model; returns reviewed-pending output, never an applied change.

See `docs/ai-os/mcp-roadmap.md` and `manifest.stub.json`.
