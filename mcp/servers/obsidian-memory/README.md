# MCP Server (skeleton) — `obsidian-memory`

**Status: planned · skeleton only · not runnable.** Phase 2A ships this as a
planning skeleton — `README.md` + `manifest.stub.json` only. There is no
server code.

## Purpose

A read-only MCP bridge to the Obsidian vault — targeted note search and
metadata for agents, with citations.

## Safety boundary

- Read-only. No writes to the vault.
- **No raw note contents to any browser / dashboard.** The server may return
  search snippets and metadata to an agent; a browser surface receives only
  counts, paths, and timestamps.
- No mass-dumping the vault. Targeted retrieval only.
- No secret access — files that may hold credentials are excluded.
- First real (read-only) implementation: roadmap **Phase 2D / 3**.

## Planned tools (not yet implemented)

- `obsidian-memory.search` — targeted note search (returns cited snippets).
- `obsidian-memory.recent` — recently modified notes (metadata only).
- `obsidian-memory.metadata` — vault counts and freshness.

See `docs/ai-os/mcp-roadmap.md` and `manifest.stub.json`.
