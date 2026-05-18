---
description: Run a Helix-workflow task — plan, pre-flight, execute, review, log.
argument-hint: [task description]
---

Run the Helix workflow for: $ARGUMENTS

## Steps

1. Classify and confirm this is a `helix`-type task.
2. Plan the work (Codex planning for high-stakes tasks).
3. Pre-flight: read the repo `CLAUDE.md`, run `git status`, GitNexus impact check.
4. Execute in the correct isolated workspace — never span `[sol]` / `[f2p]` / `[meta]`.
5. Codex review of the diff before commit.
6. Append an Obsidian log entry.

Follow `.claude/skills/helix-workflow/SKILL.md`. Do not commit without review,
and never push unless the user explicitly says so.
