---
name: gitnexus-analysis
description: Protocol for using GitNexus before code changes — impact analysis, blast radius, change detection. Use before editing any non-trivial symbol.
---

# GitNexus Analysis

GitNexus is the codebase-memory / code-graph layer. Use it before edits.

## When to use

- Before modifying any function, class, or method → impact analysis.
- Before committing → change detection.
- When exploring unfamiliar code → query for execution flows.

## This skill does not replace the existing GitNexus skill suite

The full GitNexus tool / resource / CLI reference lives in
`.claude/skills/gitnexus/` (`gitnexus-exploring`, `gitnexus-impact-analysis`,
`gitnexus-debugging`, `gitnexus-refactoring`, `gitnexus-guide`, `gitnexus-cli`).
This skill is the **protocol wrapper** — it says *when* to reach for those, and
is not a copy of them.

## Protocol

1. `gitnexus_impact({ target, direction: "upstream" })` before editing a symbol.
2. Report blast radius (direct callers, affected processes, risk level) first.
3. Warn the user on HIGH / CRITICAL risk before proceeding.
4. `gitnexus_detect_changes()` before committing.
5. Re-run `gitnexus analyze` after major commits.
