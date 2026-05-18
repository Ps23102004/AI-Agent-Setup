# Agent Development Kit (Phase 2A)

The Agent Development Kit (ADK) is the clean Claude Code operating layer for the
AI OS. Phase 2A is the **inert foundation** — repo structure, safe templates,
and documentation. Nothing in it executes automatically.

## Components

### `.claude/CLAUDE.md`
The global Claude Code rules. Phase 2A added an "Agent Development Kit" section
and an expanded layout — additive only; existing safety, Helix, AI Council, and
Obsidian rules are unchanged.

### `.claude/agents/` — native subagents
Native Claude Code subagents (loadable, with YAML frontmatter). Phase 2A agents
declare **minimal read-only tools** (`Read, Grep, Glob`) and observe/plan only.

| Agent | Role |
|-------|------|
| `codex-reviewer` | Strict read-only change reviewer |
| `helix-operator` | Helix-workflow planner (read-only in Phase 2A) |
| `repo-explorer` | Read-only codebase navigation |
| `test-planner` | Plans test coverage (does not run tests) |
| `docs-logger` | Drafts documentation / log entries |

`.claude/agents/README.md` documents the agent contract and the `agents/` vs
`subagents/` split.

### `.claude/agents/` vs `.claude/subagents/`
- `.claude/agents/` — native Claude Code subagents (new, Phase 2A).
- `.claude/subagents/` — **legacy** AI Council role documents. Left untouched.
Reconciling the two is a deliberate future task (Phase 2B), not Phase 2A.

### `.claude/skills/` — protocol skills
Native `SKILL.md` directories alongside the existing flat legacy skill files:
`helix-workflow`, `gitnexus-analysis`, `obsidian-memory`, `local-llm-routing`,
`mcp-development`, `rag-architecture`, `ruflo-orchestration`, `octogent-dashboard`.
They are protocol/wrapper docs — they describe *how* to work, and do not
duplicate existing tooling (e.g. `gitnexus-analysis` points at the existing
`.claude/skills/gitnexus/` suite).

### `.claude/commands/` — slash commands
Prompt templates: `helix-task`, `codex-review`, `gitnexus-map`, `obsidian-log`,
`pulse-status`, `ai-os-roadmap`. Read-only unless a command explicitly logs.

### `.claude/hooks/` — inert hook examples
`*.example.sh` templates plus a README. They are **inert**: not executable, not
registered in any `settings.json`, never auto-run. Activating a hook is a
deliberate future step.

### `mcp/` — MCP skeletons
`mcp/README.md` plus seven `mcp/servers/<name>/` skeletons, each exactly
`README.md` + `manifest.stub.json` (`runnable: false`). No runnable server code.
See `mcp-roadmap.md`.

### `docs/ai-os/` — architecture docs
This directory: the all-phase roadmap, this ADK doc, the RAG map, the MCP
roadmap, the RuFlo/Octogent placement doc, and the Phase 2A report.

## Safety posture

Phase 2A is structure, templates, and docs only. No live actions, no subprocess
execution, no autonomous dispatch, no secrets, no runnable MCP servers, no
active hook wiring, no PulseCore runtime changes. Every capability that grants
execution power is planned in `all-phase-roadmap.md` and gated behind Phase 6.
