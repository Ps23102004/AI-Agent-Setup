# Local-LLM Environment Audit — 2026-05-18

> **Superseded** by `2026-05-18-provider-registration.md` (same day, later in
> the session). Gemma is now installed (`gemma4:26b`, `gemma4:31b`) and
> `gpt-oss:20b` was added — the "Gemma not installed" finding below is the
> historical Phase 13–14 state, kept for the record. Use the registration doc.

Audited during the PulseOS Phase 13–14 build. This records what local-model
capacity exists for the AI Council's Tier 4, so the feedback loop knows which
rails are real.

## Ollama models installed

| Model | Council rail | Role | Status |
|-------|--------------|------|--------|
| `qwen2.5-coder:14b` | `qwen` | Coding drafts / refactors | ✅ installed |
| `qwen3-coder:30b` | `qwen` | Coding drafts / refactors (larger) | ✅ installed |
| `deepseek-r1:14b` | `deepseek` | Debugging / reasoning critic | ✅ installed |
| `nomic-embed-text` | — | Embeddings (semantic memory) | ✅ installed |
| Gemma | `gemma` | Summarizer / lightweight fallback | ⛔ **not installed** |

## Findings

- **Qwen** and **DeepSeek** rails have real local capacity. Qwen has two
  installed coders (14b and 30b); the larger model is the default coding draft.
- **Gemma is not installed.** The `gemma` rail is `planned` in
  `COUNCIL_RAIL_INFO`. A summarization council run cannot use a real Gemma
  draft until `ollama pull gemma…` is run (a separate, deliberate step — not
  done in this session; installs are Parth-gated per the repo safety rules).
- No feedback entries were recorded this session: **PulseOS does not call local
  models** — it records runs the operator performed. No local model was invoked
  in the Phase 13–14 build, so there is no real weak-output feedback to file.
  The 3 fixture council runs (`lib/pulse/fixtures/council-runs.json`) are demo
  data and are labelled as such.

## How this feeds the council

When the operator next routes a `coding` / `debugging` / `summarization` task to
a local model and Claude/Codex review finds the output weak, file a
`feedback-template.md` entry here and mirror the lesson into the Obsidian
council log. That is the loop: weak local output → recorded lesson → better
context next time. It is human-driven; nothing retries automatically.
