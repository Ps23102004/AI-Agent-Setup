# Turn-4 Final Position — <agent>

> Copied from `~/AI-Agent-Setup/tools/ai-council/templates/final-position.md`.
> Use one of these per agent at `runs/<run-id>/turn4/<agent>.md`.
> **Round-robin mode only.** If the run is in compact mode, this turn does not happen.
>
> This is the **final position**: your committed recommendation after reading peers' turn-3 rebuttals. ChatGPT's draft synthesis uses this turn as the primary input. The synthesis records the explicit delta from your turn-1 (if any) in § 1.3 per-agent verdict.

---

## Identity
- **Agent:** `Codex | ChatGPT | Gemini | Grok | Claude`
- **Tier (per [[12 - Shared Council Room Protocol]] § Hierarchy):** `1 | 2 | 3 | 4`
- **Connector (per [[13 - Model Connector Registry]]):** `Native CLI | Browser (Playwright MCP)`
- **Run id:** `<ISO-timestamp>--<slug>`
- **Turn:** 4 (final position — written after reading every peer's turn-3 rebuttal)
- **Peers' turn-3s reviewed:** `<list>`

> **Reporting chain reminder:**
> - **Codex (Tier 1):** your final position is what your approval gate will reason from in stage B. Be precise — the gate verdict comes next.
> - **ChatGPT (Tier 2):** your final position is what your stage-A draft synthesis will reason from. Use the turn-4 final positions of Gemini and Grok as primary research/critique inputs.
> - **Gemini / Grok (Tier 3):** your final position reports through ChatGPT.
> - **Claude (Tier 4):** member-mode final position; moderator duties remain separate.

## 2. Final recommendation (one sentence)
<one sentence — the action you commit to. May equal turn-1 or differ.>

## 3. Delta from turn-1
> What changed in your recommendation between turn-1 and now? "Nothing" is a valid and common answer.

- **Recommendation:** `same` | `<new recommendation — verbatim turn-4>`
- **Initial recommendation (turn-1, for the record):** `<verbatim turn-1 recommendation>`
- **Confidence:** `<turn-1 level>` → `<final level>`
- **Key reason for shift (if any):** <one line; cite the peer critique or evidence that moved you, or `n/a — no shift`>

## 4. What I now agree with (that I didn't fully agree with in turn-1)
> List specific peer positions you now accept after the rebuttal round. Name peers; one-line reason each.

- **<peer> on <topic>:** <one line>
- …

If nothing changed: `nothing — my turn-1 agreements stand unchanged`.

## 5. What I still disagree with
> Lingering disagreements after the full exchange. Name peers; one-line reason why no shift after rebuttal.

- **<peer> on <topic>:** <one line — why their rebuttal did not move me>
- …

If full convergence: `none — full convergence after turn-3 rebuttals`.

## 6. Final confidence
- **Level:** `low | medium | high`
- **Why:** <one line>

## 7. New sources (since turn-1)
> Only required for Gemini if new sources surfaced during turn-3. Other tiers leave `n/a` unless they added evidence.

- <url + one-line on what it supports>
- …

If none: `n/a` or `none`.

## 8. Hallucinated-attribution check
> Same rule as turn 2 / turn 3 — any quote of a peer's turn-3 rebuttal must be verbatim.

- `confirmed | flagged | paraphrase_drift`

## 9. Safety self-check
- No API keys in this response? `yes | no`
- No Helix paths or content in this response? `yes | no`
- No destructive UI suggestions in this response? `yes | no`
- All peer quotes ≤25 words? `yes | no`

If any check is `no`, do not paste this back. Tell the moderator instead.

## Related
- Brief: `runs/<run-id>/council-brief.md`
- Own turn-1: `runs/<run-id>/turn1/<agent>.md`
- Own turn-2: `runs/<run-id>/turn2/<agent>.md`
- Own turn-3: `runs/<run-id>/turn3/<agent>.md`
- Peer turn-3s: `runs/<run-id>/turn3/*.md`
- Plan: [[12 - Shared Council Room Protocol]] § Round-Robin Discussion Mode
- Plan: [[13 - Model Connector Registry]]
- Plan: [[03 - Agent Roles]]
