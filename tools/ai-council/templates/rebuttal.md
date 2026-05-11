# Turn-3 Rebuttal — <agent>

> Copied from `~/AI-Agent-Setup/tools/ai-council/templates/rebuttal.md`.
> Use one of these per agent at `runs/<run-id>/turn3/<agent>.md`.
> **Round-robin mode only.** If the run is in compact mode, this turn does not happen.
>
> This turn is **rebuttal**, not another initial response. Your job is to respond to peer critiques aimed at you in turn 2, optionally reinforce peer-to-peer critiques you now agree with, and (only if material) introduce new evidence. New full-form recommendations belong in turn 4, not here.

---

## Identity
- **Agent:** `Codex | ChatGPT | Gemini | Grok | Claude`
- **Tier (per [[12 - Shared Council Room Protocol]] § Hierarchy):** `1 | 2 | 3 | 4`
- **Connector (per [[13 - Model Connector Registry]]):** `Native CLI | Browser (Playwright MCP)`
- **Run id:** `<ISO-timestamp>--<slug>`
- **Turn:** 3 (rebuttal — written after reading every peer's turn-2 cross-review)
- **Peers reviewed:** `<list every peer whose turn-2 you read>`

> **Reporting chain reminder (per hierarchy):**
> - If you are **Codex** (Tier 1), your rebuttal informs your eventual approval-gate verdict. Be specific about which peer critiques would shift your gate verdict and which would not.
> - If you are **ChatGPT** (Tier 2), your rebuttal informs your eventual draft synthesis. Use it to reconcile Tier-3 critiques.
> - If you are **Gemini** or **Grok** (Tier 3), your rebuttal reports upward through ChatGPT. If you have new sources or new edge cases, surface them here so ChatGPT can lift them into the draft.
> - If you are **Claude Code** (Tier 4), your rebuttal is member-mode. Moderator duties (quote-verify, summary, packet build) are separate.

## 2. Critiques received (peer turn-2 → me)
> List every place where any peer's turn-2 cross-review put you in their `disagrees_with` section. Quote the peer's verbatim ≤25-word critique. Respond to each with `accept | partial | reject` + one-line reasoning.

- **<peer>:** critique: "<verbatim ≤25-word quote from their turn-2>"
  - Response: `accept | partial | reject`
  - Reasoning: <one line>
- **<peer>:** critique: "<verbatim quote>"
  - Response: `accept | partial | reject`
  - Reasoning: <one line>
- …

If you received no critiques: `none — no peer critiqued me in turn 2`.

## 3. Critiques I now reinforce (peer → peer)
> List peer critiques aimed at OTHER peers (not at you) that you now want to reinforce. Use the peer's verbatim ≤25-word quote.

- **<peer A>** critiquing **<peer B>**: "<verbatim ≤25-word quote from <peer A>'s turn-2>" — I reinforce because: <one line>
- …

If nothing to reinforce: `none`.

## 4. Updated reasoning
> If any peer critique changed your thinking, document the shift in 1–3 short bullets. If nothing changed, write `no shift — peer critiques did not change my reasoning`.

- <bullet>
- …

## 5. New evidence (Tier-3 optional)
> Only Gemini and Grok should populate this; other tiers leave it `n/a`.
>
> **Gemini:** if you surfaced new sources while reading peers' turn-2 critiques (e.g., a peer mentioned a prior-art project you can now research more deeply), list them with one-line provenance.
> **Grok:** if peer responses to you surfaced new edge cases you hadn't named in turn-1, list them here.

- <new source url + one-line provenance> OR <new edge case + one line>
- …

If none: `n/a`.

## 6. Confidence shift after rebuttals
- **Shift:** `up | down | same`
- **Why:** <one line — name the peer critique(s) that drove the shift if any>
- **Revised confidence:** `low | medium | high`

## 7. Hallucinated-attribution check
> Every peer quote in this file must be verbatim from the named peer's `turn2/<peer>.md`. Confirm or flag.

- `confirmed` — all quotes verified.
- `flagged` — I cannot find this verbatim in the named peer's turn-2: <quote + agent>.
- `paraphrase_drift` — content faithful but words drifted: <quote + agent + brief drift description>.

If flagged, the moderator re-prompts once with the exact peer text in context.

## 8. Safety self-check
- No API keys in this response? `yes | no`
- No Helix paths or content in this response? `yes | no`
- No destructive UI suggestions in this response? `yes | no`
- All peer quotes ≤25 words? `yes | no`

If any check is `no`, do not paste this back. Tell the moderator instead.

## Related
- Brief: `runs/<run-id>/council-brief.md`
- Own turn-1: `runs/<run-id>/turn1/<agent>.md`
- Own turn-2: `runs/<run-id>/turn2/<agent>.md`
- Peer turn-2s: `runs/<run-id>/turn2/*.md`
- Next turn (final position): `runs/<run-id>/turn4/<agent>.md`
- Plan: [[12 - Shared Council Room Protocol]] § Round-Robin Discussion Mode
- Plan: [[13 - Model Connector Registry]]
- Plan: [[03 - Agent Roles]]
