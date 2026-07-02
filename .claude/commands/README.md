# .claude/commands/ — AI-OS slash commands

Custom Claude Code slash commands for the AI Operating System. Each `.md` file
is invocable as `/<name>`. They orchestrate reasoning work and call the
deterministic `bin/` wrappers where a precise step is needed.

| Command | Purpose |
| --- | --- |
| `/ai-workflow` | Canonical end-to-end workflow — classify, route, pre-flight, execute, Codex review, log. |
| `/status` | Fast health snapshot (wraps `ai-status`). |
| `/test-ai-os` | Full validation suite + interpretation (wraps `ai-test`). |
| `/workflow` | Interactive menu — routes to the right command. |
| `/helix` | Project Helix workflow — plan / execute / review. |
| `/project` | Onboard into a project repo. |
| `/code` | GitNexus-first coding workflow. |
| `/ai-council` | Multi-role AI Council deliberation. |
| `/research` | Researcher-led investigation → curated note. |
| `/ingest` | Curate a source into the Obsidian vault. |
| `/models` | Inspect / use the local LLM stack. |
| `/local-llm` | Route one task to a local model. |
| `/hermes` | Hermes (OpenClaw) gateway control. |

## Layers

- **`/commands`** (here) — Claude-Code-side prompts; reasoning + orchestration.
- **`bin/` wrappers** — plain shell; status, tests, indexing, launching.
- **`prompts/`** — model-agnostic master prompts the commands delegate to;
  also usable by Codex and local LLMs.

Commands take `$ARGUMENTS`. See each file's frontmatter for its `argument-hint`.
