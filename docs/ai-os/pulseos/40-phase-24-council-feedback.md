# PulseOS — Phase 24: Council Feedback-Loop Hardening

**Status:** built · **real** (operator-invoked CLI + read-only panel) ·
gated by `codex-review-phases-24-27.md`.

Phase 14 gave PulseOS the `LocalModelFeedback` *shape*. Phase 24 turns it into a
working **feedback loop**: when Claude or Codex finds a local model's council
turn weak, the reviewer records hardened, append-only **advisory evidence** —
and that evidence becomes searchable, both directly and through Phase 22 memory.

## What shipped

| Piece | What it is |
|-------|-----------|
| `lib/pulse/feedback.ts` | The pure feedback-log module — build, validate, parse, summarize, search, and the Phase 22 memory bridge. |
| `pulse-council-run feedback` | Capture a `LocalModelFeedback` record into `.pulseos/feedback-log.jsonl`. |
| `pulse-council-run feedback-list` | Print the recorded feedback + a summary. |
| `pulse-council-run feedback-search` | Keyword-search the feedback log (advisory, cited). |
| `pulse-memory` feedback indexing | `pulse-memory index` now also reads `feedback-log.jsonl`, so feedback is retrievable in Phase 22 memory with a `feedback-log.jsonl#<id>` citation. |
| `FeedbackPanel` | A read-only Observer panel — feedback records, weakness counts, retry tally. |

## What a feedback record captures

Each `LocalModelFeedback` ties the issue to its council run and answers the four
questions Codex set:

- **model** — `rail` (qwen / deepseek / gemma / gptoss)
- **prompt summary** — `promptSummary`
- **issue** — `detail` + `weaknesses` (`wrong` / `missing-context` /
  `hallucination` / `weak-pattern`)
- **missing context** — the `missing-context` weakness + `detail`
- **hallucination / unsafe risk** — the `hallucination` weakness + `detail`
- **better answer pattern** — `betterPattern`
- **retry recommendation** — `retryRecommended` (a boolean **note**)
- plus `runId` (citation), `reviewer`, `reviewNotes`, `createdAt`

## The one rule — feedback cannot act

By construction, not by configuration:

- **Feedback cannot retry.** `retryRecommended` is a boolean note. Recording
  feedback re-invokes no model, queues no work, and changes no routing matrix.
- **Feedback cannot act.** The hardened forbidden-key guard rejects `execute`,
  `retry`, `retryNow`, `dispatch`, `approval`, `action`, `command`, every
  inbound shape, and every secret shape. `feedback.ts` imports nothing from
  `actions`, `approvals`, `action-gateway`, or `council-runtime`.
- **Feedback carries no secret.** `looksLikeSecret` screens every text field;
  `buildFeedbackRecord` redacts on the way in and `validateFeedbackRecord`
  rejects a record that still carries a secret.
- **Feedback cannot finalize a run.** It is a separate log line, never a
  `CouncilRun` field. `validateCouncilRun` still owns the Claude + Codex
  finalization gate.

## Stop lines (carried from the Codex review)

No automatic model retry · no prompt self-modification without operator review ·
no feedback-to-approval or feedback-to-action path · no autonomous routing loop.

## Tests

`lib/pulse/feedback.test.ts` (19) + `pulse-council-run.test.ts` feedback parity
and CLI-helper tests (7 new). They assert: the schema rejects imperative /
secret / inbound / action keys; `retryRecommended` is data only; feedback cannot
finalize a council run by itself; the parser drops invalid records; the `.mjs`
mirror never drifts from `feedback.ts`. **436 tests pass; `npm run build` clean.**

## Real / mock / blocked

- **Real:** feedback capture, the feedback log, the search, the Phase 22 memory
  indexing, the read-only Observer panel.
- **Mock:** none.
- **Blocked:** automatic retry, autonomous council routing, any
  feedback-to-action path — all remain out of scope by Codex's stop lines.
