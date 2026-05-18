# Local-LLM Feedback Loop

This directory holds the **feedback loop** for the AI Council's local models
(Tier 4 — Qwen, DeepSeek, Gemma, GPT-OSS). It records what a weak or local model
got wrong on a council run so the next attempt can be primed with better
context. (`nomic` is a local rail too, but it produces embeddings — not
reviewable deliberation output — so the feedback loop does not track it.)

It is part of PulseOS Phase 14 (`docs/ai-os/pulseos/28-phase-14-ai-council-runtime.md`).
The code model is `LocalModelFeedback` in
`tools/dashboard/pulseos/lib/pulse/council.ts`.

## The rule that makes this safe

The feedback loop is **advisory only**. A feedback record is a *note for a
human*, never an instruction for a machine:

- `retryRecommended` is a boolean **flag**. Nothing in PulseOS — or anywhere in
  the AI OS — acts on it. It does not trigger a model call, queue work, create
  an `ApprovalIntent`, invoke a CLI, or change the routing matrix.
- Recording feedback **never re-runs** the model. A retry is a separate,
  deliberate, human-initiated action.
- A feedback record is an observability record. It describes; it never dispatches.

This is the condition Codex set in `codex-review-ai-council-runtime.md` §5.

## When to record feedback

Record a `LocalModelFeedback` entry when a local model (Qwen / DeepSeek / Gemma
/ GPT-OSS) produced output that Claude or Codex review found weak — i.e. the
turn's `verdict` was `rejected` or `improved`, not `accepted`.

## What to record

| Field | Meaning |
|-------|---------|
| `rail` | The local model — `qwen`, `deepseek`, `gemma`, or `gptoss`. |
| `taskKind` | The council task kind (`coding`, `debugging`, …). |
| `promptSummary` | A short summary of the prompt the model was given. |
| `responseSummary` | A short summary of what the model produced. |
| `reviewer` | Who caught it — `claude` or `codex`. |
| `weaknesses` | One or more of: `wrong`, `missing-context`, `hallucination`, `weak-pattern`. |
| `detail` | What was wrong / missing / hallucinated / weak. |
| `betterPattern` | The pattern to try next time (e.g. a context to prime). |
| `retryRecommended` | Whether a retry is worth it — **advisory only**. |
| `reviewNotes` | Free-form reviewer notes. |

The four questions a record should answer (Codex §5):

1. What did the model misunderstand?
2. What context was missing?
3. Did it invent facts, files, APIs, or capabilities?
4. Was the reasoning pattern weak or incomplete — and would a retry help, with
   what added context?

## How to use it

1. Copy `feedback-template.md` for a new entry, or capture the fields in a
   `CouncilRun`'s `feedbackNotes` when recording the run with `pulse-council`.
2. File the entry in this directory, dated.
3. Mirror the lesson into Obsidian (the council log template) so the next
   session is primed.

## Files

- `feedback-template.md` — the per-entry template.
- `2026-05-18-provider-registration.md` — the registered local + web provider
  rails, what each model is good for, and how to review its output. **Current.**
- `2026-05-18-environment-audit.md` — the original Phase 13–14 availability
  audit. **Superseded** by the provider-registration doc above.
