# bin/ — AI Operating System wrapper scripts

Plain-shell CLI tools for the AI-OS. They work in any terminal — no Claude Code
required. The matching Claude Code slash commands live in `.claude/commands/`.

## Install

```bash
echo 'source ~/AI-Agent-Setup/bin/aliases.sh' >> ~/.zshrc
source ~/.zshrc
```

`aliases.sh` puts `bin/` on `PATH` and adds short aliases (`ais`, `ait`, `aim`, …).

## Wrappers

| Command | Alias | Purpose |
| --- | --- | --- |
| `ai-status` | `ais` | Fast read-only health snapshot of the whole stack. |
| `ai-test` | `ait` | Validation suite — PASS/WARN/FAIL across every component. `--quick` skips slow checks. Exit 1 on any FAIL. |
| `ai-models` | `aim` | Local LLM (Ollama) + obsidian-mind: `list` · `ask` · `think` · `run` · `search` · `reindex`. |
| `ai-helix` | `aih` | Project Helix entry point + workflow reminder. |
| `ai-council` | `aic` | AI Council role routing + entry point. |
| `ai-project` | `aip` | Read-only onboarding summary for a project repo. |
| `ai-ingest` | — | Knowledge-ingest pipeline orientation. |
| `openclaw-local` | `ocl` | Hermes (OpenClaw) gateway control: `status` · `logs` · `open` · `restart`. |
| `gitnexus-start` | `gnx` | Build the GitNexus knowledge graph for a repo. |

Every wrapper supports `--help`. `_lib.sh` is a shared helper library (sourced,
not executed).

## Relationship to slash commands

- **`bin/` wrappers** — deterministic shell. Status, tests, launching, indexing.
- **`.claude/commands/`** — Claude-Code-side prompts that orchestrate reasoning
  work and call these wrappers where a deterministic step is needed.

Bash 3.2 compatible (macOS default `/bin/bash`).
