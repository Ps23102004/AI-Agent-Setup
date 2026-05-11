# Turn-2 Cross-Review — <agent>

> Copied from `~/AI-Agent-Setup/tools/ai-council/templates/cross-review.md`.
> Use one of these per agent at `runs/<run-id>/turn2/<agent>.md`.
> This is **not** another initial response. Every field below must reference at least one peer by name. New content outside the brief and outside peer responses goes in `unique_addition` and is flagged `out_of_scope` in the synthesis.

---

## Identity
- **Agent:** `Codex | ChatGPT | Gemini | Grok | Claude`
- **Tier (per [[12 - Shared Council Room Protocol]] § Hierarchy):** `1 (Codex) | 2 (ChatGPT) | 3 (Gemini or Grok) | 4 (Claude)`
- **Connector (per [[13 - Model Connector Registry]]):** `Native CLI | Browser (Playwright MCP)`
- **Run id:** `<ISO-timestamp>--<slug>`
- **Turn:** 2 (cross-review — written after reading all peers' turn-1 responses)
- **Peers reviewed:** `<list of agents whose turn-1 responses you read>` (must include every available peer)

> **Reporting chain reminder (per hierarchy):**
> - If you are **Codex** (Tier 1), your cross-review is part of your "final reviewer posture" — it informs the turn-4 approval gate.
> - If you are **ChatGPT** (Tier 2), your cross-review is the precursor to the draft synthesis. Lean into coordinating Gemini's research and Grok's critique into a coherent picture.
> - If you are **Gemini** or **Grok** (Tier 3), your cross-review reports upward through ChatGPT — call out which of your turn-1 findings ChatGPT should lift into the draft synthesis.
> - If you are **Claude Code** (Tier 4), your cross-review is in member-mode. Your moderator duties (quote-verify peer quotes, write `shared_context.md`) are separate and not in this file.

## Agrees with
> List peers you agree with and the specific point of agreement. Quote a fragment ≤25 words from their turn-1 response.

- **<peer>:** "<verbatim ≤25-word quote>" — reason: <one line on why this is correct>
- **<peer>:** "<verbatim ≤25-word quote>" — reason: <one line>
- …

If you agree with nobody, write `none — see disagrees_with`.

## Disagrees with
> List peers you disagree with and the specific point of disagreement. Quote a fragment ≤25 words from their turn-1 response.

- **<peer>:** "<verbatim ≤25-word quote>" — reason: <one line on why this is wrong / risky / unsupported>
- **<peer>:** "<verbatim ≤25-word quote>" — reason: <one line>
- …

If you disagree with nobody, write `none — convergence`. The synthesis treats convergence as a confidence-raiser.

## Unique addition
> The single most important thing **only you** saw that no peer mentioned. One sentence.

<one sentence; `none` if you have nothing peers did not cover>

## Confidence shift
> Did reading the peers change your confidence in your own turn-1 recommendation?

- **Shift:** `up | down | same`
- **Why:** <one line>
- **Revised confidence:** `low | medium | high`

## Factual corrections
> If you spotted a factual error in any peer's response, list it here. Required for **Gemini** if any peer made an unsupported factual claim.

- **<peer>:** claimed "<verbatim ≤25-word quote>" — correction: <one line + source url if you have one>
- …

If none: `none`.

## Best-and-worst-pick preview
> One-line vote-pass preview. The formal vote (if called) goes in `vote.md`; this is your gut read after cross-review.

- **Best peer recommendation so far:** `<agent>` — <one-line reason>
- **Worst peer recommendation so far:** `<agent>` — <one-line reason>

You may pick yourself, but if you pick yourself as best, justify in one line why each peer's was insufficient.

## Hallucinated-attribution check
> Confirm every quote in this file is verbatim from the named peer's `turn1/<peer>.md`.

- `confirmed` — all quotes verified against the peer files I was given.
- `flagged` — I noticed a peer claimed something I cannot find in their turn-1 response: <quote + agent>.

If `flagged`, the moderator re-prompts with the exact peer text in context.

## Safety self-check
- No API keys in this response? `yes | no`
- No Helix paths or content in this response? `yes | no`
- No destructive UI suggestions in this response? `yes | no`
- All peer quotes ≤25 words? `yes | no`

If any check is `no`, do not paste this back. Tell the moderator instead.

## Related
- Brief: `runs/<run-id>/council-brief.md`
- Own turn-1: `runs/<run-id>/turn1/<agent>.md`
- Peer turn-1s: `runs/<run-id>/turn1/*.md`
- Plan: [[12 - Shared Council Room Protocol]]
- Plan: [[13 - Model Connector Registry]]
- Plan: [[03 - Agent Roles]]
