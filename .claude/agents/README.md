# `.claude/agents/` — Native Claude Code Subagents

This directory holds **native Claude Code subagents** (added in Phase 2A).
Claude Code loads each `*.md` file here as a delegatable subagent, using the
YAML frontmatter (`name`, `description`, `tools`).

## Phase 2A safety posture

- Every agent declares **minimal read-only tools** (`Read, Grep, Glob`).
  `tools` is never omitted — omitting it would inherit the full tool set.
- Phase 2A agents **observe and plan only**. None can edit files, run commands,
  or perform actions. Execution capability is gated to the Phase 6
  Action-Layer Safety Model — see `docs/ai-os/all-phase-roadmap.md`.

## `agents/` vs `subagents/` — compatibility notes

The repo has two directories, intentionally, for now:

| Directory | What it is | Status |
|-----------|-----------|--------|
| `.claude/agents/` | Native Claude Code subagents (this directory) | Active · Phase 2A read-only |
| `.claude/subagents/` | Legacy AI Council role documents | Untouched · reference only |

`.claude/subagents/` predates the native `agents/` convention and holds the AI
Council role docs (`council-chair`, `codex-planner-manager`, `gemini-researcher`,
`grok-critic`, `chatgpt-prompter`, `claude-operator`, `obsidian-logger`). Phase
2A does **not** migrate, delete, rename, or duplicate it.

**Reconciliation** — folding the legacy role docs into native `agents/` — is a
deliberate future task (Phase 2B governance work), not part of Phase 2A.

## Agents in this directory

| Agent | Role | Tools |
|-------|------|-------|
| `codex-reviewer` | Strict read-only change reviewer | `Read, Grep, Glob` |
| `helix-operator` | Helix-workflow planner (read-only in Phase 2A) | `Read, Grep, Glob` |
| `repo-explorer` | Read-only codebase navigation | `Read, Grep, Glob` |
| `test-planner` | Plans test coverage (does not run tests) | `Read, Grep, Glob` |
| `docs-logger` | Drafts documentation / log entries | `Read, Grep, Glob` |
| `research-scout` | Plans/scopes research (does not browse) | `Read, Grep, Glob` |
| `workflow-critic` | Critiques plans/changes for scope + governance gaps | `Read, Grep, Glob` |

The curated role mapping for these agents — and the roles fulfilled outside
`agents/` (Codex CLI, the Claude operator, the local-LLM router) — lives in
`docs/ai-os/agent-roster.md`. New agents are added only for a real recurring
gap; the AI OS deliberately runs a small, curated set, not a large agent pack.
