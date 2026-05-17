---
description: Inspect and use the local LLM stack (Ollama) + semantic memory
argument-hint: [optional: task to route to a local model]
---

Manage the local model stack. Request: $ARGUMENTS

## Local models and their roles
- `qwen3-coder:30b` — heavy coding
- `qwen2.5-coder:14b` — fast coding (default coder)
- `deepseek-r1:14b` — reasoning / planning
- `nomic-embed-text` — embeddings (obsidian-mind)

## Steps
1. Run `ai-models` to list installed models and confirm Ollama is healthy.
2. If `$ARGUMENTS` names a task, pick the right model for it and run:
   - coding → `ai-models ask "<task>"`  (or `run qwen3-coder:30b` if heavy)
   - reasoning/analysis → `ai-models think "<task>"`
   - vault recall → `ai-models search "<query>"`
3. If `$ARGUMENTS` is empty, report the model inventory and their roles, and
   ask what the user wants to run.

These models are the **local fallback workers** of the AI-OS — everything runs
on-device, no API keys, no network.
