# `mcp/` — MCP Tool-Bridge Skeletons (Phase 2A — docs only)

MCP (Model Context Protocol) is the standard typed bridge between agents and
tools. This directory holds the **planning skeletons** for the AI OS MCP
servers. Phase 2A is documentation only — there is **no runnable server code**.

## Status: SKELETON

Every directory under `mcp/servers/` contains exactly:

- `README.md` — what the server will expose and its safety boundary.
- `manifest.stub.json` — a non-loadable planning manifest with `runnable: false`.

There is no `package.json`, no `server.py` / `index.ts`, no `src/`, no
lockfiles, no executable scripts, and no Claude MCP registration. **None of
these servers can run.**

## Capability staging

MCP servers advance through capability classes, each gated by a roadmap phase
(see `docs/ai-os/all-phase-roadmap.md` and `docs/ai-os/mcp-roadmap.md`):

1. **Skeleton** (Phase 2A — here) — docs + stub manifest.
2. **Read-only** (Phase 2C / 2D) — status / query / context. No mutation.
3. **Action** (Phase 7+) — scoped, approved, audited. Gated behind the
   Phase 6 Action-Layer Safety Model.

## Planned servers

| Server | Purpose | First real phase |
|--------|---------|------------------|
| `gitnexus-status` | Read-only code-graph index / status bridge | 2D |
| `obsidian-memory` | Read-only vault search (no note contents to browser) | 2D / 3 |
| `pulsecore-status` | Read-only PulseCore graph / status bridge | 2D |
| `pulseos-status` | Read-only PulseOS health-snapshot bridge | 2D |
| `local-llm-router` | Local LLM model inventory / routing | 2D / 4 |
| `openclaw-status` | Read-only Hermes (OpenClaw) channel / status bridge | 2D / 10 |
| `ruflo-status` | Read-only RuFlo telemetry bridge | 2D / 8 |
| `octogent-status` | Read-only Octogent specialist / status bridge | 2D / 9 |

All action capability is deferred behind Phase 6.

## Framework (Phase 2C)

Phase 2C added the skeleton framework around the server stubs:

- `registry.json` — catalog of all planned servers and their capability class.
- `CONVENTIONS.md` — directory layout, capability classes, tool naming, the
  manifest format, and the read-only inertness rule.
- `schemas/server-manifest.schema.json` — the schema every `manifest.stub.json`
  conforms to.
- `contracts/read-only-tool-contracts.md` — planned read-only tool I/O contracts.
- `fixtures/` — inert sample response shapes for Phase 2D server tests.

No runnable server code is added in Phase 2C.
