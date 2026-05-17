---
description: Route a task to a local LLM (Ollama) — private, offline, no API keys
argument-hint: [task or question]
---

Route this to a **local model**: $ARGUMENTS

## When to use local models
Privacy-sensitive work, offline work, cheap bulk passes, or as a fallback when
hosted models are unavailable. Everything runs on-device.

## Steps
1. Pick the model for the job:
   - coding → `qwen2.5-coder:14b` (fast) or `qwen3-coder:30b` (heavy)
   - reasoning / analysis / planning → `deepseek-r1:14b`
2. Run it:
   - `ai-models ask "$ARGUMENTS"`   — fast coder
   - `ai-models think "$ARGUMENTS"` — reasoning model
   - `ai-models run <model> "$ARGUMENTS"` — explicit model
3. Return the model's answer. If the output is weak, say so and suggest
   escalating to a hosted model or the AI Council.

If `$ARGUMENTS` is empty, ask what the user wants to run and on which model.
