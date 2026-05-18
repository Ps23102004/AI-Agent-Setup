---
description: Map the repo with GitNexus — impact, blast radius, related symbols.
argument-hint: [symbol or concept]
---

GitNexus mapping for: $ARGUMENTS

## Steps

1. If the index is stale, say so and suggest `npx gitnexus analyze`.
2. For a symbol: `gitnexus_impact` (blast radius) + `gitnexus_context`
   (callers / callees / processes).
3. For a concept: `gitnexus_query` for related execution flows.
4. Report the risk level and affected processes.

Read-only. Follow `.claude/skills/gitnexus-analysis/SKILL.md`.
