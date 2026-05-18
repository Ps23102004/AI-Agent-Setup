# PulseOS — Phase 25: Bounded Live Web-Provider Call

**Status:** built · **real** (live path implemented + exercised) ·
gated by `codex-review-phases-24-27.md`.

Phases 15–16 let PulseOS call **local** Ollama models. Every web rail stayed
gated — "env-configured, no live call". Phase 25 opens exactly **one** bounded
live path: a single operator-invoked request to **one** web provider, behind an
explicit `--live` flag. Without that flag the path is a deterministic **mock** —
no network, no key, no cost.

## What shipped

| Piece | What it is |
|-------|-----------|
| `lib/pulse/web-provider.ts` | The pure adapter — provider registry, bounds, `WebProviderCall` record, mock construction, cost estimation, validation. |
| `pulse-web` CLI | `providers` (list + key/live status) · `call` (mock by default, `--live` for one real request) · `list`. |
| `WebCalls` panel | A read-only Observer panel — each call marked `real · live` / `mock` and `advisory`, with cost. |

## The provider — OpenAI first (Codex's choice)

Codex named **OpenAI first**. So `openai` is the one provider with
`liveEnabled: true`, on a tiny low-cost model allowlist — **`gpt-4o-mini`**.
`gemini` and `grok` are registered for the mock path and the dashboard posture
only; a live call to either stays gated (`liveEnabled: false`) — Codex
authorised **one** web rail, no fan-out.

## The bounds — every call

- **Prompt budget** — `WEB_PROMPT_CHARS_MAX = 1200`; an over-budget prompt is
  REJECTED, never silently truncated.
- **Output cap** — `WEB_OUTPUT_CHARS_MAX = 2000`.
- **Output-token cap** — `WEB_MAX_OUTPUT_TOKENS = 256` (`max_tokens`).
- **Timeout** — 30 s default, 60 s hard ceiling; an `AbortController` aborts.
- **Cost metadata** — every record carries `estimatedCostUsd` + a `costNote`.
- **Secret redaction** — `promptSummary` and `outputText` are secret-redacted;
  the API key is read from the environment / `.env.local` at call time and is
  **never printed, logged, or stored**. The record holds no key.
- **One request** — no streaming, no retries, no fan-out.

## The live call result (2026-05-18)

The one bounded live call was exercised: `pulse-web call --provider openai
--task task-25 --prompt "…" --live`. It made a real HTTPS request to
`api.openai.com`, authenticated successfully, and returned **HTTP 429 — account
quota exhausted**. The bounded adapter handled it exactly as designed: an honest
`error` record, **$0 cost**, no secrets printed, graceful fallback, no crash.

→ The live path is **real and proven to reach the provider**. A successful
advisory response needs OpenAI account quota/billing — that is the one external
thing still blocked, and it is an account-billing state, not a code gate.

## Stop lines (carried from the Codex review)

No dashboard-triggered web call · no multi-provider fan-out · no automatic
retries · no secret echoing or request-body logging · no conversion of a
response into an approval or an action.

## Tests

`lib/pulse/web-provider.test.ts` (21) + `scripts/pulse-web.test.ts` parity (8).
They cover: the registry + one-live-rail invariant; bounds (prompt reject,
output cap, timeout clamp); cost estimation (sub-cent, never rounds to 0);
deterministic mock construction; the forbidden-key / advisory guards; the model
allowlist; every honest call status; and the `.mjs` ↔ `.ts` parity.
**465 tests pass; `npm run build` clean.**

## Real / mock / blocked

- **Real:** the bounded live web-provider path — implemented, tested, and
  exercised (one real OpenAI request reached the API). The mock path. The
  read-only Observer panel. Cost metadata.
- **Mock:** the default `call` path; the gemini/grok paths (registered, gated).
- **Blocked:** a *successful* advisory web response — needs OpenAI account
  quota (HTTP 429 today). Multi-provider fan-out, retries, streaming, and
  dashboard-triggered calls remain out of scope by Codex's stop lines.
