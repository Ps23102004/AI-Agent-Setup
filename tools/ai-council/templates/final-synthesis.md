# Final Synthesis — <slug>

> Copied from `~/AI-Agent-Setup/tools/ai-council/templates/final-synthesis.md`.
> Claude Code holds the pen but **authority is split by hierarchy**:
>   - § 1 is owned by **ChatGPT** (Tier 2 — Workflow + Prompt + Research Manager).
>   - § 2 is owned by **Codex** (Tier 1 — Final Reviewer, binding gate).
>   - § 3 is owned by **Claude Code** (Tier 4 — Operator). Populated **only** if § 2 verdict = `approved`.
>   - § 4 is metadata, written by the moderator (Claude Code).
> Every section is required. Order is fixed. This is the artifact the Obsidian decision note links to.

---

## Run identity
- **Run id:** `<ISO-timestamp>--<slug>`
- **Mode:** `manual | semi-auto`
- **Hierarchy applied:**
  - Tier 1 Final Reviewer: Codex (native Codex CLI)
  - Tier 2 Workflow/Prompt/Research Manager: ChatGPT (browser via Playwright MCP)
  - Tier 3 Research: Gemini (browser); Critique: Grok (browser)
  - Tier 4 Operator + Moderator: Claude Code (native CLI)
- **Roster status:**
  - Codex: `ok | unavailable`
  - ChatGPT: `ok | unavailable`
  - Gemini: `ok | unavailable`
  - Grok: `ok | unavailable`
  - Claude: `ok` (always — moderator)
- **Vote pass:** `yes | no` (reason if `no`)
- **Synthesised (ISO):** `<YYYY-MM-DDTHH:MM:SS>`

---

## § 1. ChatGPT-coordinated draft synthesis (Tier 2)
> Authored by ChatGPT. If ChatGPT was `unavailable`, Claude (moderator) authored this section inline; in that case, set `chatgpt_unavailable: yes` here.
> `chatgpt_unavailable:` `yes | no`

### 1.1 Decision (one sentence)
<one sentence — the action the council recommends>

### 1.2 Top dissent (one sentence + agent)
<one sentence — name the agent that holds the strongest counterposition and what it is>

If no real dissent: `none — convergence`.

### 1.3 Per-agent verdict
> One line per agent. Note whether each agent's position was upheld or overridden, and why.

- **Codex:** <upheld / partial / overridden> — <one-line contribution>
- **ChatGPT:** <upheld / partial / overridden> — <one-line contribution>
- **Gemini:** <upheld / partial / overridden> — <one-line contribution>
- **Grok:** <upheld / partial / overridden> — <one-line contribution>
- **Claude (member):** <upheld / partial / overridden> — <one-line contribution>

### 1.4 Factual corrections (Gemini → who)
- **<agent corrected>:** claimed "<verbatim ≤25 words>" → correction: <one line + source>
- …

If none: `none`.

### 1.5 Surviving Grok edge cases
- <edge case 1>
- <edge case 2>
- …

If none survived cross-review: `none`.

### 1.6 Confidence (drafted by ChatGPT; Codex may revise in § 2)
- **Level:** `low | medium | high`
- **Why:** <one line>
- **Convergence?** `yes | no` (yes if all available agents agreed in cross-review)
- **Unresolved disagreement?** `yes | no`

---

## § 2. Codex approval gate (Tier 1 — binding)
> Authored by Codex. Verdict is binding. If Codex is `unavailable`, this section is filled with `pending-codex` and no execution plan is written in § 3.

### 2.1 Verdict
`approved | changes-requested | blocked | pending-codex`

### 2.2 Conditions (required if `changes-requested` or `blocked`)
<one paragraph — the specific changes ChatGPT must make for a revised draft, or the redline that caused the block>

### 2.3 Codex override?
`codex_override:` `yes | no`

If `yes`, name the Tier-3 agent (Gemini or Grok) Codex requested directly (bypassing ChatGPT coordination) and the specific request: <one paragraph>.

### 2.4 Codex reasoning
<one paragraph — why approved / why changes / why blocked. Quote any peer text Codex relied on (≤25 words per quote)>

### 2.5 Revision history (only if a `changes-requested` cycle ran)
- **Cycle 1:** <conditions Codex set> → <ChatGPT's revision summary> → <new verdict>
- **Cycle 2:** <only present if escalated to user as `unresolved`>

---

## § 3. Claude Code execution plan (Tier 4)
> Populated **only if § 2 verdict = `approved`**. If § 2 is `changes-requested` / `blocked` / `pending-codex`, leave this section as `not-populated — gate: <verdict>`.
> Claude does **not** execute during this workflow. This section is the plan the user reviews before triggering execution.

### 3.1 Exact next step
<one sentence — what Claude does next>

### 3.2 Files that will change
- <absolute or repo-relative path 1> — <one line on the change>
- <path 2> — <one line>
- …

If nothing changes on disk: `none — read-only / decision-only run`.

### 3.3 Reversal recipe
<one line — exact command(s) to undo, or `irreversible` if applicable>

### 3.4 Post-execution checklist
- [ ] `git status` confirms the expected files changed.
- [ ] Tests / typecheck pass where applicable.
- [ ] Obsidian log appended (via `obsidian-log` skill).
- [ ] Re-index vault so the next council run sees this decision.

---

## § 4. Run metadata
- **Run folder:** `~/AI-Agent-Setup/tools/ai-council/runs/<run-id>/`
- **Obsidian decision note:** `<absolute path to the note that links to this synthesis>`
- **Memory hit consulted:** `<vault path>` or `none`
- **Output-contract summary (machine-readable):**

  ```yaml
  decision: "<§ 1.1 verbatim>"
  codex_gate: approved | changes-requested | blocked | pending-codex
  codex_conditions: "<§ 2.2 verbatim or null>"
  codex_override: yes | no
  top_dissent: { agent: "<agent or null>", reason: "<one line or null>" }
  vote_pass: yes | no
  convergence: yes | no
  unresolved: yes | no
  execution_plan_populated: yes | no
  next_step: "<§ 3.1 or 'not-populated'>"
  run_folder: "<absolute path>"
  obsidian_note: "<absolute path>"
  memory_hit: "<vault path or none>"
  ```

---

## § 5. Safety self-check (moderator)
- No API keys quoted in this synthesis? `yes`
- No Helix paths quoted in this synthesis? `yes`
- No destructive UI suggestions promoted by this synthesis? `yes`
- Every peer quote verified against the source `turn1/<peer>.md`? `yes`
- Codex's verdict matches verbatim what Codex returned? `yes`

If any are `no`, the synthesis must be rewritten before logging to Obsidian.

---

## Related
- Brief: `runs/<run-id>/council-brief.md`
- All turn-1 responses: `runs/<run-id>/turn1/*.md`
- All cross-reviews: `runs/<run-id>/turn2/*.md`
- Vote: `runs/<run-id>/vote.md` (if a vote pass was called)
- Plan: [[12 - Shared Council Room Protocol]]
- Plan: [[13 - Model Connector Registry]]
- Plan: [[03 - Agent Roles]]
- Log: [[04 - Installation Log]]
