# MCP Roadmap

MCP (Model Context Protocol) is the standard typed bridge between agents and
the tools/systems of the AI OS. Phase 2A ships **skeletons only** — see `mcp/`.

## MCP as a tool bridge

Without MCP, every agent↔tool integration is bespoke. MCP gives a uniform,
typed contract: a server exposes named tools with declared inputs/outputs, and
any MCP-capable agent (Claude Code and others) calls them through one protocol.
For the AI OS, MCP is the seam between agents and GitNexus, Obsidian, PulseCore,
the local LLMs, Hermes (OpenClaw), RuFlo, and Octogent.

## Capability classes

Every MCP server advances through three classes, each gated by a roadmap phase:

1. **Skeleton** (Phase 2A) — `README.md` + `manifest.stub.json` (`runnable:
   false`). Planning only; no code.
2. **Read-only** (Phase 2C build → Phase 2D ship) — status / query / context
   tools. No filesystem writes, no shell, no network mutation.
3. **Action** (Phase 7+) — scoped, approved, audited mutation. Gated behind the
   Phase 6 Action-Layer Safety Model.

A server never advances a class without satisfying its phase's safety gate.

## Planned servers

| Server | Bridges to | First real phase | Action phase (if any) |
|--------|-----------|-------------------|------------------------|
| `gitnexus-status` | GitNexus code graph | 2D | — (stays read-only) |
| `obsidian-memory` | Obsidian vault | 2D / 3 | 7 (governed note writes) |
| `pulsecore-status` | PulseCore graph | 2D | — (PulseCore stays read-only) |
| `local-llm-router` | Ollama models | 2D / 4 | 4 (advisory delegation) |
| `openclaw-status` | Hermes (OpenClaw) gateway | 2D / 10 | 10 (governed IO) |
| `ruflo-status` | RuFlo telemetry | 2D / 8 | 8 (governed swarm exec) |
| `octogent-status` | Octogent specialists | 2D / 9 | 9 (governed sessions) |

## Roadmap

- **Phase 2A — skeletons** *(done)* — `mcp/` + 7 server skeletons, all
  `runnable: false`, no code.
- **Phase 2C — skeleton infrastructure** — tool-naming conventions, capability
  manifests, mock contracts, test fixtures proving inertness.
- **Phase 2D — read-only servers** — implement the read-only tool sets; prove
  with tests that mutation attempts fail closed.
- **Phase 6 — Action-Layer Safety Model** — required before any action server.
- **Phase 7 — limited action servers** — narrow, approved, audited mutations.
- **Phases 8–10** — RuFlo / Octogent / Hermes (OpenClaw) action capability, each gated
  behind Phase 6.

## Safety

- No production action server exists or is planned before Phase 6.
- Read-only servers fail closed on any mutation attempt.
- No secrets in manifests or server code; tokens are read at runtime
  server-side, never logged or exposed to a browser.
- No MCP server is registered with Claude Code in Phase 2A.

See `all-phase-roadmap.md` and `.claude/skills/mcp-development/SKILL.md`.
