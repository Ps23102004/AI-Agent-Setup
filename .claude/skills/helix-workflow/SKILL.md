---
name: helix-workflow
description: Protocol for running a Helix-workflow task — plan with Codex, execute in isolation, review, log. Use when a task is routed as `helix` type.
---

# Helix Workflow

The Helix workflow is the disciplined path for substantial repo work.

## Steps

1. **Classify** — confirm the task is `helix` type.
2. **Plan (Codex)** — Codex produces the execution plan.
3. **Pre-flight** — read the repo `CLAUDE.md`, run `git status`, GitNexus impact check.
4. **Execute (Claude)** — isolated workspace; honor `[sol]` / `[f2p]` / `[meta]` separation.
5. **Review (Codex)** — Codex reviews the diff before commit.
6. **Log** — append to the Obsidian install log / project journal.

## Rules

- Never mix Helix workspaces.
- Treat Helix repos as read-only from the global setup unless invoked inside one.
- GitNexus impact analysis before editing any symbol.
- No commit without Codex review on high-stakes changes.

## Related

- `.claude/commands/helix-task.md`
- `.claude/agents/helix-operator.md`
