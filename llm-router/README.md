# ai-os-llm-router — Local LLM Router (Phase 4)

Advisory-only routing of bounded tasks to local Ollama models. Phase 4 of the
Codex-approved campaign.

> **Advisory only.** The router invokes local models for *suggestions*. Output
> is always labelled advisory and is **never applied** — it must be reviewed by
> Claude or Codex. Local models get **no tool authority**: the router runs no
> shell, calls no MCP action tool, and triggers no further execution.

## What it does

- **Task taxonomy** — `code-assist`, `reasoning`, `plan`, `critique`,
  `summarize`, `classify`, `draft`.
- **Routing** — each task maps to a primary model plus fallbacks
  (`llm-router.config.json`); e.g. `code-assist` → `qwen2.5-coder`,
  `reasoning` → `deepseek-r1`.
- **Resilience** — per-model retries, timeout, and fallback to the next model.
- **Advisory result** — `{ advisory: true, disclaimer, task, model, status,
  output, retries, fallbackUsed, durationMs }`.
- **Local-only** — fails closed if the Ollama URL is not loopback; prompts
  never leave the host.

## Usage

```bash
cd llm-router
npm install
npm run build

node dist/cli.js health                       # Ollama reachability + model list
node dist/cli.js route summarize "<prompt>"    # route a task; prints an advisory result
npm test                                       # run the test suite
```

## Configuration — `llm-router.config.json`

- `ollamaUrl` — loopback only.
- `timeoutMs`, `maxRetries`, `maxPromptChars`.
- `routing` — per-task primary model + fallbacks.

## Scope (Phase 4)

In scope: advisory routing of tasks to local models with retries, fallback,
timeouts, health checks, and a loopback-only guard.

Not in scope (deferred): no autonomous execution, no streaming consumer, no
tool/action callbacks. The local model never gains tool authority — that would
require the Phase 6 Action-Layer Safety Model.
