---
description: Run a real Codex CLI architecture / code review of the current work.
argument-hint: [what to review]
---

Run a Codex CLI review of: $ARGUMENTS  (default: current uncommitted changes)

## Steps

1. Summarize what is being reviewed — a diff, a file, or a design.
2. Invoke the **real** Codex CLI (never simulate it):
   `codex -m gpt-5.5 -c model_reasoning_effort=high exec "<review prompt>" < /dev/null`
3. Present Codex's verdict verbatim first (approve / modify / block), then risks.
4. Apply Codex's required changes before proceeding.

Use the real CLI — do not simulate Codex. Do not push on Codex's behalf.
