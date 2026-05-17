---
description: Canonical end-to-end AI-OS workflow — classify, route, pre-flight, execute, Codex review, Obsidian log
argument-hint: [task description] [--repo path] [--type repo|research|content|university|gamedev|helix|personal]
---

Run the **canonical AI Operating System workflow** for the task: $ARGUMENTS

This is the single canonical entry point for any non-trivial task. Follow the
full contract in `.claude/workflows/ai-workflow.md` exactly:

1. **Classify** the task type (Step 1).
2. **Route** it through the AI Council roles (Step 2).
3. **Pre-flight** the repo — `git status`, repo `CLAUDE.md`, GitNexus (Step 3).
4. **Obsidian lookup** for related notes before acting (Step 4).
5. **Execute** the smallest viable change (Step 5).
6. **Codex review** — the binding gate; no commit or log before a verdict lands
   (Step 6).
7. **Log** to Obsidian with the Codex verdict captured verbatim (Step 7).

Honor every stop condition in the workflow doc. Do not substitute other slash
commands for this loop — they may run inside it, never in place of it.
