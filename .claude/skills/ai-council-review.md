---
name: ai-council-review
description: Run a multi-model AI Council review on a question or proposed change. Returns a decision with named dissents. Use for high-stakes or irreversible decisions only.
---

# Skill: ai-council-review

Run an AI Council deliberation. The output is a **decision** plus a written record of dissents.

## When to invoke

- Architecture choices that ripple across components
- Irreversible or expensive actions
- Cross-repo refactors (especially across Helix workspaces)
- A material disagreement between Claude Operator and Codex Strategist

Do **not** invoke for: routine bug fixes, single-file edits, anything reversible quickly.

## Inputs

- `question`: one sentence stating the decision
- `context` (optional): files, prior decisions, constraints
- `members` (optional): override the default roster

Default roster:
1. Codex Strategist — recommends an approach
2. Gemini Researcher — brings outside context
3. Grok Critic — adversarial red team
4. Claude Operator — execution feasibility check

## Protocol

1. **Frame** the question in one sentence.
2. **Collect positions** independently. Each member returns:
   - Recommendation
   - Top risk
   - Confidence (low / medium / high)
3. **Surface disagreement.** Quote divergent points; do not smooth them over.
4. **Decide.** Choose one option. Name the dissents.
5. **Log** via `obsidian-log` with `kind: decision`.

## Output format

```
Question: ...
Options: ...
Positions:
  - Codex: <recommendation> | risk: <top risk> | conf: <low|med|high>
  - Gemini: ...
  - Grok: ...
  - Claude: ...
Decision: ...
Dissents: ...
Reason: ...
Next step: ...
```

## Boundaries

- Council outputs a **recommendation + decision record**. Execution still goes through Claude Operator.
- A council cannot authorize global tool installs without explicit user confirmation.
- A council cannot authorize destructive shared-system actions on its own.
