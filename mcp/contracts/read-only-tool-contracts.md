# Read-Only Tool Contracts

Planned read-only tools for the AI-OS MCP servers. These are **contracts**
(documentation) — nothing here is implemented in Phase 2C. Phase 2D implements
them as real read-only servers. Every tool is `read-only` or `advisory`; none
mutates state, runs shell, writes files, or performs external IO.

Notation: each tool lists its `kind`, an `input` shape, and an `output` shape.

## gitnexus-status

- `gitnexus-status.index` — read-only
  - input `{}` · output `{ indexedCommit, currentCommit, fresh, stats: { nodes, edges, clusters, flows } }`
- `gitnexus-status.query` — read-only
  - input `{ concept: string }` · output `{ flows: [{ name, symbols: [...] }] }`
- `gitnexus-status.context` — read-only
  - input `{ symbol: string }` · output `{ callers: [...], callees: [...], processes: [...] }`
- `gitnexus-status.impact` — read-only
  - input `{ symbol: string }` · output `{ riskLevel, affectedProcesses: [...] }`

## obsidian-memory

- `obsidian-memory.search` — read-only
  - input `{ query: string, limit?: number }` · output `{ results: [{ relPath, snippet, modifiedMs }] }`
- `obsidian-memory.recent` — read-only
  - input `{ limit?: number }` · output `{ notes: [{ relPath, modifiedMs }] }`
- `obsidian-memory.metadata` — read-only
  - input `{}` · output `{ noteCount, lastModifiedMs }`
  - note: snippets are returned to the agent only; a browser surface receives metadata only.

## pulsecore-status

- `pulsecore-status.graph` — read-only
  - input `{}` · output `{ nodes: [...], edges: [...] }`
- `pulsecore-status.node` — read-only
  - input `{ id: string }` · output `{ id, state, detail, checks: [...] }`

## pulseos-status

- `pulseos-status.status` — read-only
  - input `{}` · output `{ reachable, agents: [{ id, state }], host: {...} }`

## local-llm-router

- `local-llm-router.models` — read-only
  - input `{}` · output `{ models: [{ name, sizeBytes }] }`

## openclaw-status

- `openclaw-status.gateway` — read-only
  - input `{}` · output `{ connected, version }`
- `openclaw-status.channels` — read-only
  - input `{}` · output `{ channels: [{ id, configured, running }] }`
- `openclaw-status.sessions` — read-only
  - input `{}` · output `{ count }`

## ruflo-status

- `ruflo-status.daemon` — read-only · input `{}` · output `{ running, pid? }`
- `ruflo-status.tasks` — read-only · input `{}` · output `{ total, byStatus: {...} }`
- `ruflo-status.agents` — read-only · input `{}` · output `{ total }`

## octogent-status

- `octogent-status.api` — read-only · input `{}` · output `{ reachable }`
- `octogent-status.terminals` — read-only · input `{}` · output `{ total, byState: {...} }`
- `octogent-status.tentacles` — read-only · input `{}` · output `{ total }`

## Inertness

No action-kind tool appears above. Phase 2D servers must reject any unsupported
or mutating call with an error (fail closed) — never a side effect. Action
tools are introduced no earlier than Phase 7, behind the Phase 6 safety model.
