# AI-Agent-Setup

Personal AI operating system configuration, multi-agent workflows, local LLM routing, MCP servers, and Obsidian semantic memory tooling.

## Repository Layout

- **`.claude/`** — Claude Code agents, slash commands, hooks, skills, subagents, and workflow definitions (`ai-council`, `helix`, `obsidian-memory`, `autobrowse`, etc.).
- **`bin/`** — Shell entrypoints and aliases (`ai-council`, `ai-helix`, `ai-ingest`, `ai-models`, `ai-project`, `ai-status`, `ai-test`, `gitnexus-start`, `openclaw-local`).
- **`llm-router/`** — TypeScript CLI and router configuration for local LLM dispatch.
- **`mcp/`** — Read-only MCP server registry, schemas, contracts, and status servers (`gitnexus-status`, `local-llm-router`, `obsidian-memory`, `octogent-status`, `openclaw-status`, `pulsecore-status`, `pulseos-status`, `ruflo-status`).
- **`obsidian-mind/`** — Python indexer, FTS/embedding scripts, and MCP server for Obsidian vault semantic search.
- **`rag/`** — TypeScript RAG CLI and test suite.
- **`tools/`** — Supporting utilities (`ai-council`, `autobrowse`, `browser-orchestration`, `council-dispatcher`, `dashboard`, `orchestration`, `webclaw`).
- **`prompts/` & `templates/`** — Reusable prompt templates and review packets.
- **`docs/`** — Architecture maps, roadmaps, governance notes, and phase reports.

## Quick Start

- See component-specific READMEs inside `bin/`, `llm-router/`, `mcp/`, `obsidian-mind/`, `rag/`, and `tools/` for setup and usage instructions.
- Run TypeScript package tests inside `llm-router/`, `mcp/`, or `rag/` with `npm test`.
