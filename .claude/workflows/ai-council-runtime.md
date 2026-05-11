---
name: ai-council-runtime
trigger: /ai-council-runtime
description: Runtime layer for the AI Council. Defines when Claude calls out to real models (via OpenRouter or direct provider APIs), how the decision record is built, and how the result feeds Obsidian + RuFlo. Complements (does not replace) the in-thread workflow in `ai-workflow.md`.
---

# Workflow: /ai-council-runtime

Until this phase, the AI Council has been an **in-thread role pattern** — Claude plays each council member inside one conversation (`ai-workflow.md`).

This workflow defines the **runtime upgrade**: when Claude must actually call out to the other models (or print a manual-paste packet) and collect independent positions before executing. The sandbox lives in `~/AI-Agent-Setup/tools/ai-council/`.

---

## Trigger

`/ai-council-runtime <one-sentence question>` — explicit invocation.

Implicit invocation: any time the `ai-workflow` loop reaches a step that meets one of the **mandatory** triggers below, Claude must switch to this workflow before continuing.

---

## Mandatory triggers (Claude MUST invoke the runtime)

Run the runtime — do **not** rely on in-thread roles only — when any of these hold:

1. **Architecture decision** that ripples across more than one component or repo.
2. **Irreversible / expensive** action: production data, third-party commitments, schema migrations, paid services, sending messages to humans.
3. **Cross-repo refactor**, especially anything that could touch Helix workspaces (even adjacent paths).
4. **New global install** or new MCP server.
5. **Material disagreement** between Claude's planner-pass and reviewer-pass in the same thread.
6. **High-visibility deliverable** (public-facing content, scripts, posts) before publish.

Skip the runtime (in-thread roles are fine) for: typo fixes, single-file local edits, reversible local experiments, formatting.

---

## Inputs required

1. One-sentence question or proposed action.
2. Task type (see `skills/council-routing.md` for the seven types).
3. Context bundle: relevant file paths, prior decisions, constraints.
4. Optional: roster override (default is the full five — ChatGPT, Codex, Claude, Gemini, Grok).

If `.env` is missing or empty, automatically fall back to **mode: manual** (Option D).

---

## Step 1 — Pre-flight safety

Run before any model is called:

1. **Helix check.** If any context path matches `COUNCIL_BLOCK_PATHS` (Helix workspaces), halt and ask. Helix never enters council context unless explicitly invoked from inside a Helix repo.
2. **Secret check.** Scan the context bundle for anything matching API-key patterns (`sk-…`, `xai-…`, `AIza…`, `ya29.…`, AWS access patterns). If any match, halt and redact.
3. **Path scope.** Confirm every referenced file is under `~/AI-Agent-Setup/`, `~/AI-Brain/Obsidian-Vault/`, or a non-Helix project directory.
4. **Key presence.** Confirm whichever keys the chosen routing mode needs. If missing → switch to manual mode and warn.

If any check fails, stop and surface the reason. Do not silently degrade.

---

## Step 2 — Mode selection

Decide routing mode in this order:

1. If `COUNCIL_ROUTING=manual` or no keys present → **manual fallback (Option D)**.
2. Else if `OPENROUTER_API_KEY` present → **OpenRouter (Option B)** *(recommended default)*.
3. Else if any direct-provider key(s) present → **direct (Option C)** for those roles, **manual** for the rest.

State the chosen mode in one line before continuing.

---

## Step 3 — Build role packets

For each council member produce a JSON packet:

```json
{
  "role": "Codex",
  "question": "<one sentence>",
  "context": "<bounded context bundle, never including Helix paths>",
  "instructions": "<role-specific prompt from prompts/codex.md>",
  "expected_output": {
    "recommendation": "string",
    "top_risk": "string",
    "confidence": "low|medium|high",
    "dissents_with": "string|null"
  }
}
```

Role-specific instructions live in `~/AI-Agent-Setup/tools/ai-council/prompts/` (filled in at install). Until then, use the role definitions in `AI Setup/03 - Agent Roles.md` verbatim.

Default roster mapping:

| Role     | Default model (OpenRouter id) |
| -------- | ----------------------------- |
| ChatGPT  | `openai/gpt-5.1`              |
| Codex    | `openai/gpt-5-codex`          |
| Claude   | `anthropic/claude-sonnet-4.6` |
| Gemini   | `google/gemini-3-pro`         |
| Grok     | `xai/grok-4`                  |

Override via `COUNCIL_<ROLE>_MODEL` env vars.

---

## Step 4 — Collect positions

- **OpenRouter / direct mode:** call `council.py` (after install). It dispatches all role packets concurrently, with per-role timeouts, and returns a list of position records.
- **Manual mode:** Claude prints each packet as a copy-pasteable block, the user pastes results back into `runs/<timestamp>.replies.json`, and Claude reads them.

Each position must include: `recommendation`, `top_risk`, `confidence`, `dissents_with`.

If a role fails to respond (timeout / API error), record it as `unavailable` rather than skipping silently.

---

## Step 5 — Surface disagreement and decide

Claude (as chair) does NOT smooth over disagreement. Output must:

1. Quote divergent recommendations directly.
2. Name the dissents by role.
3. Choose one option and state why.
4. List any condition under which the decision should be revisited.

If two or more roles are `unavailable`, the decision is **provisional** and must be re-run before any irreversible step.

---

## Step 6 — Log the decision record

Write the run to two places:

1. `~/AI-Agent-Setup/tools/ai-council/runs/<timestamp>.json` — full record (gitignored).
2. Obsidian, via the `obsidian-log` skill with `kind: decision`:
   - Default target: `AI Setup/04 - Installation Log.md` for setup-level decisions.
   - Project decisions: relevant project journal.
   - Architecture decisions: `AI Setup/09 - AI Council Runtime Plan.md` (this phase) or the project's design doc.

Decision-record format in Obsidian:

```
Date: YYYY-MM-DD
Question: ...
Mode: openrouter | direct | manual
Roster: ChatGPT, Codex, Claude, Gemini, Grok
Positions:
  - ChatGPT: <rec> | risk: <top> | conf: <l|m|h>
  - Codex:   ...
  - Claude:  ...
  - Gemini:  ...
  - Grok:    ...
Decision: ...
Dissents: ...
Reason: ...
Next step: ...
Run file: tools/ai-council/runs/<timestamp>.json
```

---

## Step 7 — Hand off to execution / RuFlo

- **Single-actor execution:** Claude Operator picks up the decision and runs the normal `/ai-workflow` execution + review loop.
- **Future — RuFlo handoff:** when RuFlo lands, the decision record becomes the input artifact. RuFlo reads `runs/<timestamp>.json` plus the Obsidian decision note, expands the plan into parallel work units, and reports back to Pulse. Until RuFlo exists, Claude executes serially.

The decision record is the contract between council and executor. Do not paraphrase it into the executor — pass the file path.

---

## Stop conditions

Halt the workflow and surface to the user if any of these occur:

- Helix paths appear in the context bundle without explicit Helix invocation.
- A secret pattern is detected in inputs or outputs.
- Two or more roles return `unavailable` on a mandatory-trigger decision.
- Any council role recommends a global install — route through `tool-install-check` skill instead of auto-approving.
- A destructive action (force push, `rm -rf` tracked, drop table, kill shared process) appears in the decided plan without explicit user confirmation.

---

## Output contract

When the runtime finishes, print exactly:

1. Mode used.
2. Roster + availability per role.
3. Decision (one sentence).
4. Top dissent (one sentence) or "none".
5. Run file path.
6. Obsidian note path.
7. Next step.

---

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/ai-workflow.md` — in-thread loop this complements.
- Skill: `~/AI-Agent-Setup/.claude/skills/ai-council-runtime.md` — the how-to for invoking this workflow.
- Skill: `~/AI-Agent-Setup/.claude/skills/council-routing.md` — routing decision (which roles for which task type).
- Skill: `~/AI-Agent-Setup/.claude/skills/ai-council-review.md` — in-thread council-review shape.
- Sandbox: `~/AI-Agent-Setup/tools/ai-council/README.md`.
- Obsidian: `AI Setup/05 - AI Council Workflow.md`, `AI Setup/09 - AI Council Runtime Plan.md`.
