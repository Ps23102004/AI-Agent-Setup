---
description: Run the GitNexus-first coding workflow — plan, edit, review
argument-hint: [coding task]
---

Coding task: $ARGUMENTS

## Pre-flight (binding)
1. Read the repo `CLAUDE.md`.
2. `git status` — record the starting state.
3. GitNexus impact check — `gitnexus-start` if unindexed, then
   `gitnexus impact <symbol>` for the blast radius.
4. State the plan in one sentence before editing.

## Execute
5. Implement the change. Match the surrounding code's style and idiom.
6. Keep the diff minimal and focused on the task.

## Post-flight
7. Run the relevant tests / typecheck.
8. `git status` — confirm only the expected files changed.
9. Hand the diff to **Codex** for review (final gate): coverage, risk, scope.
10. Summarize: files touched, behavior change, risk, next step.

For a bug rather than a feature, use the debug workflow in
`prompts/debug-workflow.md`. Full contract: `prompts/coding-workflow.md`.
Do not commit or push unless the user asks.
