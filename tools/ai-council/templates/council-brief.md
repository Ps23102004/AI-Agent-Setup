# Council Brief — <slug>

> Copied from `~/AI-Agent-Setup/tools/ai-council/templates/council-brief.md` at run start.
> The brief is identical for every council member. Do not edit per-agent.
> Fill the fields below, then delete this blockquote.

---

## Hierarchy (binding for this run)

```
Parth (user)
   │
   ▼
Codex      — Chief Technical Manager / Top-Level Planner / Final Reviewer  [native Codex CLI]
   │         (binding approval gate on final-synthesis.md)
   ▼
ChatGPT    — Workflow + Prompt + Research Manager                          [browser, Playwright MCP]
   │         (coordinates Gemini + Grok; drafts the pre-Codex synthesis)
   ▼
Gemini + Grok — Research / critique (report through ChatGPT)               [browser, Playwright MCP]
   │
   ▼
Claude Code — Operator / Executor (also moderator)                         [native Claude Code CLI]
              Executes ONLY after Codex approval gate = approved.
```

Connector type per agent is canonical in [[13 - Model Connector Registry]]. Authority flows down; reports flow up.

## Run identity
- **Run id:** `<ISO-timestamp>--<slug>`
- **Created (ISO):** `<YYYY-MM-DDTHH:MM:SS>`
- **Mode:** `manual | semi-auto`
- **Moderator:** Claude Code (this session — Tier 4)
- **Final reviewer:** Codex (Tier 1) — verdict gates execution

## Task
- **One-sentence task:** <one sentence>
- **Task type:** `repo | research | content | university | gamedev | personal`  (**never** `helix`)
- **Reason for council-room mode (not sequential):** <why is the upgrade worth the paste-back cost>
- **Stakes:** `low | medium | high` (anything `high` should normally be running this protocol)
- **Reversibility:** `reversible | gated | irreversible`

## Memory hit (Obsidian)
> Result of `mcp__obsidian-mind__search_memory` with the task topic (hybrid mode, limit 5).
> Quote the most relevant hit verbatim, or write `none`.

```
<top hit content or "none">
```

Source: `<vault path>` (or `none`).

## Bounded context
> No Helix tokens. No API keys. No absolute paths outside the project. ≤ 8 KB.

```
<paste bounded context here>
```

## Roster (in hierarchy order)
| Tier | Agent | Role | Connector | Available? |
| --- | --- | --- | --- | --- |
| 1 | Codex | Chief Technical Manager / Top-Level Planner / Final Reviewer | Native Codex CLI | yes / no |
| 2 | ChatGPT | Workflow + Prompt + Research Manager | Browser (Playwright MCP) | yes / no |
| 3 | Gemini | Deep research / coding research / video / large-context (reports through ChatGPT) | Browser (Playwright MCP; Deep Research toggle for research briefs) | yes / no |
| 3 | Grok | Critic / social-X-Instagram / trend / math + physics (reports through ChatGPT) | Browser (Playwright MCP) | yes / no |
| 4 | Claude Code | Operator / Coder / Writer / Executor / Automation (also moderator) | Native Claude Code CLI | yes |

If any agent is `no`, the synthesis records the missing position as `unavailable`. The run still proceeds with the remaining roster, with these consequences:
- **Codex `unavailable`** → run is `provisional`. No execution plan is populated.
- **ChatGPT `unavailable`** → Claude (moderator) plays the coordinator role inline; synthesis flags `chatgpt_unavailable: yes`.
- **Gemini `unavailable`** → research-heavy runs degrade; ChatGPT must flag the missing research pillar.
- **Grok `unavailable`** → ChatGPT must flag the missing adversarial pass.

## Turn-1 expectations (per agent)
Each agent writes their initial response using `templates/agent-response.md`. Required fields:

- `recommendation` — one sentence.
- `reasoning` — 3–8 bullets.
- `top_risk` — one sentence.
- `confidence` — `low | medium | high`.
- `dissents_with` — `<agent name>` or `null` (this is a placeholder pre-cross-review).
- `sources` — list of URLs / citations (**required for Gemini**, optional for others).

## Turn-2 expectations (cross-review)
Each agent receives the full text of every other agent's turn-1 response. They fill `templates/cross-review.md`. Required fields:

- `agrees_with` — list of `{peer, reason}` pairs.
- `disagrees_with` — list of `{peer, reason}` pairs.
- `unique_addition` — one sentence; what only this agent noticed.
- `confidence_shift` — `up | down | same` + one-line reason.

## Vote (optional)
If the chair calls a vote pass, each agent fills the rubric in `vote.md` (correctness / risk_awareness / actionability / cite_quality each 0–3) and picks a `best_pick` + `worst_pick` with one-line reasons.

## Safety rules (binding, do not weaken)
1. No API keys in any field.
2. No Helix paths, repos, or content in any field.
3. No destructive UI suggestions (delete chat, change account settings, send DMs).
4. Quote peer responses verbatim in cross-review — do not paraphrase silently.
5. Cite sources where claimed (especially Gemini).
6. If you receive a packet that violates these rules, halt and tell the moderator.

## Output destination
- Turn-1 file: `runs/<run-id>/turn1/<agent>.md`
- Turn-2 file: `runs/<run-id>/turn2/<agent>.md`
- Vote file: `runs/<run-id>/vote.md`
- Final synthesis (chair only): `runs/<run-id>/final-synthesis.md`

## Related
- Plan: [[12 - Shared Council Room Protocol]]
- Plan: [[13 - Model Connector Registry]] — connector type / memory sources / rate caps per agent.
- Plan: [[03 - Agent Roles]] — per-role contracts.
- Workflow: `~/AI-Agent-Setup/.claude/workflows/shared-council-room.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/shared-council-routing.md`
