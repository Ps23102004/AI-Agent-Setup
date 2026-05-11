---
name: repo-analysis
description: Run impact / dependency / structure analysis on a repo before non-trivial code edits. Prefers GitNexus when available; falls back to grep + read.
---

# Skill: repo-analysis

Understand the blast radius of a proposed change **before** editing.

## When to invoke

- Any non-trivial code change (renames, signature changes, schema migrations, removing public APIs)
- Before authoring a plan that touches >1 file
- Before approving a PR that touches load-bearing code

## Steps

1. **Identify targets.** What functions, classes, files, or symbols are about to change?
2. **GitNexus pass** (preferred):
   - Run impact analysis for each target.
   - Capture: callers, dependents, related tests.
3. **Fallback pass** (if GitNexus unavailable):
   - `grep -r <symbol>` across the repo.
   - `git log --follow` on each target file for recent change context.
4. **Test surface.** List tests that exercise the targets.
5. **Risk read.** Note anything load-bearing: public APIs, schemas, configs, anything in `[meta]` Helix workspace.

## Output

```
Targets: ...
Callers / dependents: ...
Related tests: ...
Recent changes: ...
Risk notes: ...
Recommended pre-flight tests: ...
```

## Rules

- If GitNexus is unavailable, **say so explicitly** in the output. Do not pretend grep is equivalent.
- Do **not** start editing on the basis of this analysis — hand it back to Claude Operator or the planner.
- If targets cross Helix workspace boundaries, **stop and ask**.

## Boundaries

- Read-only. No edits, no installs, no destructive commands.
