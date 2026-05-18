# PulseOS — Phase 15: Real Model Invocation

Phase 14 ended at a STOP LINE: *"PulseOS calls no model."* Phase 15 crosses it —
under the Codex review gate (`codex-review-phases-15-23.md`) — but only for
**local Ollama models**, only through a **bounded adapter**, and only from an
**operator-invoked CLI**. The PulseOS web app still calls no model.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "bounded adapters with timeout, budget, redaction, and review metadata;
  output is advisory only").
- **Posture:** real local calls, bounded; advisory records only.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/model-adapter.ts` | The adapter — pure: registry, bounds, redaction, validation. |
| `lib/pulse/model-adapter.test.ts` | 23 tests. |
| `scripts/pulse-model.mjs` | `models` / `invoke` / `list` CLI — the real (bounded) Ollama caller. |
| `scripts/pulse-model.test.ts` | 9 parity + behaviour tests. |
| `components/observer/model-runs.tsx` | Read-only dashboard panel. |
| `lib/server/observer-source.ts` | Adds `modelInvocations` to the Observer payload. |

## The 4 adapter rails

A SUBSET of the 13 council rails — local *generation* models only:

| Rail | Ollama model | Role | Default timeout |
|------|--------------|------|-----------------|
| `qwen` | `qwen2.5-coder:14b` | Coding draft · refactors | 60 s |
| `deepseek` | `deepseek-r1:14b` | Debugging · reasoning critic | 90 s |
| `gemma` | `gemma4:26b` | Summary · local synthesis | 60 s |
| `gptoss` | `gpt-oss:20b` | Local reasoning · agent helper | 75 s |

`nomic` is excluded (it embeds, not generates — Phase 22). The Tier-3 web rails
(`chatgpt`/`gemini`/`grok`) are excluded — a web API call stays gated.

## The bounds (every real call)

- **Prompt budget** — a prompt over `PROMPT_CHARS_MAX` (2000) is **rejected**,
  never silently truncated.
- **Output cap** — the response is truncated to `OUTPUT_CHARS_MAX` (4000).
- **Token cap** — `options.num_predict` (640) caps generation at the model.
- **Timeout** — an `AbortController` aborts at the deadline; the ceiling is
  `TIMEOUT_MS_MAX` (120 s).
- **Redaction** — the prompt summary and the output are secret-redacted before
  the record is written (the raw prompt is never stored).

## The ModelInvocation record

A `ModelInvocation` is an **append-only ADVISORY record** of one call.
`advisory` is the literal `true`. It is a SEPARATE local shape — never a
`PulseEvent`, `ApprovalIntent`, or `ActionRequest`. The adapter imports nothing
from `approvals`, `actions`, or `action-gateway`: a model's output **cannot**
become an approval or an action. Status is one of `completed` / `timeout` /
`error` / `rejected` / `dry-run`.

## Strict boundaries (enforced structurally)

- The PulseOS web app calls no model — `model-adapter.ts` is pure (no `fetch`,
  no timer, no append). The real call is in `pulse-model.mjs`, run by the
  operator only.
- `pulse-model` writes ONE append-only record to `.pulseos/`; it edits no file
  elsewhere, runs no shell, spawns no process, opens no PTY.
- A forbidden-key guard rejects any imperative/authority/secret key on a record.
- The `advisory: true` invariant is validated — a non-advisory record is
  rejected.

## Verification (2026-05-18)

- 247 tests pass (was 215; +32). `npm run build` succeeds. Observer serves
  `modelInvocations`.
- A **real** invocation ran: `qwen2.5-coder:14b` answered a tiny prompt in
  8.7 s, 138 output chars, recorded `completed`.

## STOP LINE

A fresh Codex review + Parth approval is required before: a web-provider API
call, an autonomous routing loop, a scheduler/daemon around the adapter, or any
path that turns a `ModelInvocation` into an `ApprovalIntent` or `ActionRequest`.
Until then the adapter is local-only, bounded, and advisory.
