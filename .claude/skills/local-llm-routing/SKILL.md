---
name: local-llm-routing
description: Protocol for routing tasks to local Ollama models — advisory only, reviewed output, no autonomous execution. Phase 4 capability; Phase 2A is documentation only.
---

# Local LLM Routing

Local Ollama models are cheap, private fallback workers. This skill defines how
they are routed — the capability itself is **Phase 4** (deferred).

## Models (local)

- `qwen2.5-coder` / `qwen3-coder` — coding assistance, drafts.
- `deepseek-r1` — reasoning / debugging.
- `nomic-embed-text` — embeddings for retrieval.

## Routing rules

- Route by task risk: summaries / classification / drafts → local; high-stakes
  reasoning and final review → Codex / Claude.
- Local LLM output is **advisory only** — always reviewed by Claude or Codex
  before anything is applied.
- Local LLMs never edit files, never call shell, never call action tools.
- Each delegated task: max 2–3 retries, then escalate.

## Phase 2A status

Documentation only. No delegation wrapper and no `/api/chat` calls exist yet.
The delegation runtime is **Phase 4** — see `docs/ai-os/all-phase-roadmap.md`.
