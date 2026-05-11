# Turn-1 Response — <agent>

> Copied from `~/AI-Agent-Setup/tools/ai-council/templates/agent-response.md`.
> Use one of these per agent at `runs/<run-id>/turn1/<agent>.md`.
> Replace each `<…>` placeholder. Do not delete a required field; if it does not apply, write `null` and one-line why.

---

## Identity
- **Agent:** `Codex | ChatGPT | Gemini | Grok | Claude`
- **Tier (per [[12 - Shared Council Room Protocol]] § Hierarchy):**
  - Codex → Tier 1 — Chief Technical Manager / Top-Level Planner / Final Reviewer
  - ChatGPT → Tier 2 — Workflow + Prompt + Research Manager
  - Gemini → Tier 3 — Deep / coding / video / large-context research (reports through ChatGPT)
  - Grok → Tier 3 — Critic / social / trend / math / physics (reports through ChatGPT)
  - Claude → Tier 4 — Operator / Coder / Writer / Executor (also moderator)
- **Role (per [[03 - Agent Roles]] + tier above):** <verbatim role description for this agent>
- **Connector (per [[13 - Model Connector Registry]]):** `Native CLI (Claude Code / Codex) | Browser session via Playwright MCP (ChatGPT / Gemini / Grok)`
- **Run id:** `<ISO-timestamp>--<slug>`
- **Turn:** 1 (initial — written without seeing peer responses)
- **Mode:** `manual | semi-auto`

## Brief recap (one sentence)
<paraphrase the task back; this proves you understood it; do NOT change the task>

## Recommendation
<one sentence — the action you'd take if you were doing this work>

## Reasoning
- <bullet 1>
- <bullet 2>
- <bullet 3>
- <…3–8 bullets total>

## Top risk
<one sentence — the single most likely way this goes wrong>

## Confidence
`low | medium | high`

**Why this confidence level:** <one sentence>

## Sources
> Required for **Gemini**. Optional for others — but if you make a factual claim, cite it.

- <url 1> — <one line on what it supports>
- <url 2> — <one line on what it supports>
- …

If no sources: `none` (and your `confidence` cannot be `high`).

## Dissents-with (placeholder)
> Leave `null` in turn 1; the cross-review (turn 2) is where dissents are stated against named peers.

`null`

## Role-specific addenda
> Fill only the section that matches your tier; leave the others as `n/a`.

### Codex — Tier 1 — Chief Technical Manager / Top-Level Planner / Final Reviewer
- **Top-level step plan (≤7 steps):**
  1. <step>
  2. <step>
  3. …
- **Risk register:**
  - <risk 1> → <mitigation>
  - <risk 2> → <mitigation>
- **Pre-flight blockers:** <`none` or list of blockers that must clear before execution>
- **Approval posture (preview of turn-4 gate):** `likely-approve | likely-changes | likely-block` + the conditions for each.
- **Tier-3 requests (if any):** if you need a direct research follow-up from Gemini or an adversarial check from Grok, list it here (this is the `codex_override` channel — it bypasses ChatGPT coordination).

### ChatGPT — Tier 2 — Workflow + Prompt + Research Manager
- **Tightened prompt for the brief** (if it could be sharper): <one paragraph or `n/a`>
- **Output shape proposed:** <bullets / table / markdown spec / `n/a`>
- **Prompts for Tier 3 (your coordinator role):**
  - **Gemini prompt:** <one paragraph or `n/a` if no research needed>
  - **Grok prompt:** <one paragraph or `n/a` if no critique needed>
- **Initial recommendation framing for Codex review:** <one paragraph — the shape your turn-4 draft synthesis will take>

### Gemini — Tier 3 — Deep / coding / video / large-context research
- **Search strategy used:** <one sentence>
- **Deep Research mode:** `on | off` (and why)
- **Sources cited** (required; min 2 unless `personal` task):
  - <url 1> — <one line>
  - <url 2> — <one line>
- **Most authoritative source:** <url + why it's the most authoritative>
- **Large-context investigation** (if applicable): <one paragraph — codebase / docs / video summary>
- **Reports through ChatGPT:** confirm you have included a one-line summary ChatGPT can lift into the draft synthesis: <yes/no + the one-line summary>

### Grok — Tier 3 — Critic / Social / Math / Physics
- **Assumption attacked:** <which assumption in the brief is shakiest>
- **Edge cases (2–3):**
  - <edge case 1>
  - <edge case 2>
- **Social / X trend signal** (if applicable): <one line + any X-post URLs or `n/a`>
- **Math / quant / physics check** (if applicable): <one line or `n/a`>
- **Reports through ChatGPT:** confirm you have included a one-line summary ChatGPT can lift into the draft synthesis: <yes/no + the one-line summary>

### Claude Code — Tier 4 — Operator / Coder / Writer / Executor (member-mode)
- **Implementation-ready version** of the recommendation: <pseudocode / shell / file diff sketch>
- **Files that would change:** <list of absolute or repo-relative paths or `n/a`>
- **Reversal recipe:** <one line; if irreversible, say so>
- **Note:** this is your member-mode turn-1. Your **moderator** duties (writing `shared_context.md`, dispatching, quote-verifying) are mechanical and do not appear in this file. Your **execution plan** appears later, in `final-synthesis.md` § 3 — and ONLY if Codex's gate is `approved`.

## Safety self-check
- No API keys in this response? `yes | no`
- No Helix paths or content in this response? `yes | no`
- No destructive UI suggestions in this response? `yes | no`

If any check is `no`, do not paste this back. Tell the moderator instead.

## Related
- Brief: `runs/<run-id>/council-brief.md`
- Cross-review (next turn): `runs/<run-id>/turn2/<agent>.md`
- Plan: [[12 - Shared Council Room Protocol]]
- Plan: [[13 - Model Connector Registry]]
- Plan: [[03 - Agent Roles]]
