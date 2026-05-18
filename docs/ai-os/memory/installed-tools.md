# Installed Tools

What is installed and active in the AI workflow, and what each does. For the
full live/blocked/future picture see `../active-workflow-index.md`.

## Active

| Tool | Role | Notes |
|------|------|-------|
| Claude Code | Execution operator | Edits files in explicit task scope |
| Codex CLI (`gpt-5.5`) | Tier 1 planner + reviewer | `codex -m gpt-5.5 -c model_reasoning_effort=high exec "<PROMPT>"` |
| GitNexus | Repo graph + impact analysis | Indexes `AI-Agent-Setup`; MCP tools available |
| Obsidian | Long-term memory vault | `~/AI-Brain/Obsidian-Vault/` |
| `ai-os-mcp` | 8 read-only MCP servers | Status / health / inventory only; fail-closed |
| `ai-os-rag` | Obsidian RAG retrieval | Cited results; never writes the vault |
| `ai-os-llm-router` | Advisory local-LLM routing | Ollama, loopback-only; advisory output |
| Ollama | Local LLM tier | Qwen-Coder / DeepSeek-R1-class / Gemma-class |
| PulseOS / PulseCore | Health + orchestration dashboards | Observation-only |
| Gemini / Grok | Research + critique layer | Browser-session connectors |

## Repo structure (this repo)

- `.claude/agents/` — 7 read-only native subagents.
- `.claude/skills/` + `commands/` — protocols and slash commands.
- `mcp/` — MCP servers (read-only) + skeletons.
- `rag/`, `llm-router/`, `obsidian-mind/` — Phase 3/4 runtime packages.
- `docs/ai-os/` — roadmap, governance, workflow index, this memory folder.

## Parked / not installed

- `tools/dashboard/ai-maestro/` — Instagram-inspired Claude Code dashboard
  (Next.js + `node-pty`). **Untracked, not committed.** Observation-only ideas
  are useful; its real-terminal streaming is an action capability blocked
  behind Phase 6. See `../research/instagram-ai-workflow-audit.md`.
