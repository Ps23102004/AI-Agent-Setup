---
description: Run an AI Council deliberation on a decision or task
argument-hint: [decision or task]
---

Run an **AI Council** deliberation on: $ARGUMENTS

## Roles
- **ChatGPT** — prompter / synthesizer / workflow writer
- **Codex** — planner / manager / reviewer (final gate before commit)
- **Claude** — operator / coder / writer / executor (you)
- **Gemini** — researcher / coding researcher
- **Grok** — critic / edge-cases / social + math-physics

## Steps
1. **Classify** the task type: `repo` · `research` · `content` · `university` ·
   `gamedev` · `helix` · `personal`. Run `ai-council` for the routing table, or
   read `.claude/skills/council-routing.md`.
2. **Route** per the default chain for that type.
3. **Deliberate** — produce each routed role's contribution. For roles that map
   to local capability, reason in that role explicitly and label it.
4. **Synthesize** — ChatGPT-role consolidates into one recommendation.
5. **Gate** — Codex-role gives an accept / request-changes / block verdict with
   the five audit checks: coverage, risk, scope, Helix, out-of-scope.
6. **Log** — record the decision (use a Decision Record template if it is
   high-stakes).

Detailed contract: `prompts/ai-council.md`. Runtime: `.claude/workflows/ai-workflow.md`.
