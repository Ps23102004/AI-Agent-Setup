# prompts/ — Universal master prompts

Model-agnostic operational contracts for the AI Operating System. Each is a
self-contained instruction block: role, workflow, output contract, guardrails.

**Usable by Claude, Codex, and local LLMs.** Paste one as a system/instruction
block, then append the specific task.

| Prompt | Use for |
| --- | --- |
| `helix.md` | Executing a Project Helix coding task. |
| `ai-council.md` | Multi-role deliberation on a high-stakes decision. |
| `project-onboarding.md` | Starting work on an unfamiliar repo. |
| `repo-analysis.md` | Mapping a codebase / impact analysis. |
| `knowledge-ingest.md` | Distilling a source into curated Obsidian notes. |
| `coding-workflow.md` | A general feature / change request. |
| `debug-workflow.md` | Diagnosing a failure to root cause. |

## How they connect

- The `.claude/commands/` slash commands delegate to these prompts for their
  detailed contract.
- The `bin/` wrappers handle the deterministic steps the prompts reference
  (`ai-status`, `gitnexus-start`, `ai-models`, …).
- They are written without Claude-specific tool names so Codex and local models
  can run them unchanged.

Keep these in sync with `.claude/CLAUDE.md` (roles, routing, safety rules).
