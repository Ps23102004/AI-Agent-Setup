---
name: mcp-development
description: Conventions for building MCP servers for the AI OS — skeleton, then read-only, then (much later) action servers. Use when designing or documenting an MCP server.
---

# MCP Development

MCP (Model Context Protocol) is the standard typed bridge between agents and
tools. This skill defines the staged path for AI-OS MCP servers.

## Capability classes

1. **Skeleton** — docs + `manifest.stub.json` (`runnable: false`). No code.
2. **Read-only** — exposes status / query / context. No mutation.
3. **Action** — scoped, approved, audited mutation. Gated behind Phase 6.

## Conventions

- One directory per server under `mcp/servers/<name>/`.
- A skeleton directory is exactly `README.md` + `manifest.stub.json`.
- Tool names follow `<server>.<verb>`; read verbs first (`status`, `query`, `get`).
- A server never advances a capability class without satisfying its phase's
  safety gate.

## Phase 2A status

Skeleton only. No runnable server code and no Claude MCP registration. See
`docs/ai-os/mcp-roadmap.md`.
