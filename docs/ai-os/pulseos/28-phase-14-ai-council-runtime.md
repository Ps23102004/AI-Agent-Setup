# PulseOS — Phase 14: AI Council Runtime Prototype

Phase 14 gives PulseOS a **record-and-display** model for an AI Council run —
the multi-model workflow where a task is drafted by one model, executed by
Claude, and reviewed by Codex. It is a **visibility prototype, not an executor**.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-ai-council-runtime.md`
  (verdict: approve-with-conditions — record-and-display only).
- **Posture:** append-only observability records. PulseOS records and displays
  a council run; it never calls a model, never routes work, never executes a
  model's output.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/council.ts` | The council module — pure, no I/O, no model calls. |
| `lib/pulse/council.test.ts` | 29 tests. |
| `lib/pulse/fixtures/council-runs.json` | 3 demo runs (coding / debugging / repo). |
| `scripts/pulse-council.mjs` | `route` / `record` / `list` CLI (mirrors council.ts). |
| `scripts/pulse-council.test.ts` | 9 parity + behaviour tests. |
| `components/observer/council-timeline.tsx` | Read-only dashboard timeline. |
| `lib/server/observer-source.ts` | Adds `councilRuns` to the Observer payload. |

## The CouncilRun model

A `CouncilRun` is an **append-only observability record** describing a
deliberation that already happened. It is a SEPARATE local shape — never a
`PulseEvent`, never an `ApprovalIntent`, never an `ActionRequest`.

- **13 council rails** — `codex`, `claude`, `chatgpt`, `gemini`, `grok`,
  `qwen`, `deepseek`, `gemma`, `gptoss`, `nomic`, `gitnexus`, `obsidian`,
  `phone`. Each carries tier + role + audited availability metadata. (The
  `gptoss` and `nomic` rails were added by the 2026-05-18 provider
  registration — `30-provider-rails.md`.)
- **6 council event types** — `council.requested`, `council.model.started`,
  `council.model.responded`, `council.model.reviewed`,
  `council.feedback.generated`, `council.finalized`. They are a SEPARATE
  vocabulary from the 15-type `PulseEvent` schema; the two sets are **disjoint**
  (a test enforces it) and `validateEvent` **rejects** a council event type.
- A model's `outputSummary` is **advisory** until reviewed. `validateCouncilRun`
  enforces the **finalization gate**: a `finalized` run must carry review
  metadata — a non-`pending` `codexVerdict`, a non-empty `finalDecision`, and at
  least one turn reviewed by `claude` or `codex`.

## The routing matrix

`ROUTING_MATRIX` is **declarative metadata** — a taxonomy of the expected review
order. It is plain data; it dispatches nothing. The 2026-05-18 provider
registration expanded it from 6 to 9 task kinds — full registry in
`30-provider-rails.md`.

| Task kind | Routing path |
|-----------|--------------|
| `coding` | Qwen3-Coder draft → Claude execute → Codex review |
| `quick-coding` | Qwen2.5-Coder draft → Claude verify |
| `debugging` | DeepSeek + GPT-OSS critique → Claude fix → Codex review |
| `research` | Gemini / OpenAI / Grok synthesis → Claude / Codex review |
| `planning` | ChatGPT / Codex synthesis → Claude execute |
| `synthesis` | Gemma4-31B + GPT-OSS draft → Claude / Codex review |
| `summarization` | Gemma4-26B draft → Claude cleanup |
| `memory` | Nomic embeddings → Obsidian / PulseOS durable memory |
| `repo` | GitNexus analysis → local-model draft → Claude execute → Codex review |

The invariant: weaker / narrower / local models appear early; the stronger
review agents — Claude, then Codex — appear last. **Claude + Codex review is the
trust boundary** for anything that could influence implementation. The `memory`
route is the sole exception — a retrieval lane that influences nothing
executable, so it carries no review step.

## Local-LLM feedback loop

`LocalModelFeedback` records what a weak local model got wrong on a council run.
Fields: `rail` (a local rail), `taskKind`, `promptSummary`, `responseSummary`,
`reviewer`, `weaknesses` (`wrong` / `missing-context` / `hallucination` /
`weak-pattern`), `detail`, `betterPattern`, `retryRecommended`, `reviewNotes`.

`retryRecommended` is a **note, never an instruction** — nothing in PulseOS acts
on it. Protocol + template: `docs/ai-os/local-llm-feedback/`.

## Strict boundaries (Codex conditions, enforced structurally)

- `council.ts` imports nothing from `actions`, `action-gateway`, or `approvals`
  — a council record can never become an `ApprovalIntent` or `ActionRequest`.
- No model SDK client, no `fetch`, no Ollama call, no CLI execution.
- No shell, `spawn`, PTY, scheduler, watcher, or autonomous retry loop.
- The 15-type `PulseEvent` schema is **unchanged**.
- The dashboard timeline is read-only — no run button, no dispatch path.

## STOP LINE

A fresh Codex review + Parth approval is required before: any model API call,
any local Ollama invocation from PulseOS, autonomous routing, any retry loop /
daemon / scheduler, or any conversion of council output into an `ApprovalIntent`
or action. Until then PulseOS records and displays council runs only.
