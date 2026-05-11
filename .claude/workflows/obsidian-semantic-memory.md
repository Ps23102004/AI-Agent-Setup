---
name: obsidian-semantic-memory
description: End-to-end workflow for building, refreshing, and querying the Obsidian Mind semantic-memory layer. Local embedder (Ollama) + local vector DB (LanceDB) + MCP server.
---

# Workflow: obsidian-semantic-memory

The Phase 3 workflow. Indexes the Obsidian vault, exposes it as a tool to the council, and keeps the index fresh.

> Status: **planning complete, not installed.** Do not execute any install step without explicit user confirmation per the safety rules.

---

## Components

| Component        | Role                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------- |
| Ollama           | Local embedder runtime. Hosts `nomic-embed-text` (768-dim).                           |
| LanceDB          | Local file-based vector DB at `~/AI-Brain/Obsidian-Mind/index.lance/`.                |
| Indexer (Python) | Walks the vault, chunks, embeds, writes to LanceDB. Incremental on mtime.             |
| MCP server       | Wraps LanceDB. Exposes `obsidian_search` and `obsidian_fetch` to Claude Code et al.   |
| Exclusion list   | `.obsidian/`, `00 - Inbox/`, `08 - Archive/`, `*secret*`, `*key*`, `.env*`, etc.      |

---

## Layout

```
~/AI-Brain/Obsidian-Vault/             ← source of truth, never written by this workflow
~/AI-Brain/Obsidian-Mind/
  ├── index.lance/                     ← vector DB tables
  ├── manifest.json                    ← {path: {mtime, sha256, chunk_count}}
  ├── exclude.txt
  └── logs/rebuild-YYYY-MM-DD.log

~/AI-Agent-Setup/obsidian-mind/
  ├── pyproject.toml
  ├── .venv/                           ← project-local venv (not global install)
  └── obsidian_mind/
      ├── __init__.py
      ├── chunk.py                     ← heading-aware hybrid chunker
      ├── embed.py                     ← Ollama client (HTTP 11434)
      ├── index.py                     ← walk + chunk + embed + write
      ├── search.py                    ← query → top-k chunks + re-rank
      └── mcp_server.py                ← stdio MCP server
```

---

## Trigger phrases

- `/obsidian-mind rebuild` — full rebuild from scratch.
- `/obsidian-mind refresh` — incremental rebuild (mtime diff).
- `/obsidian-mind search <query>` — interactive search.
- `/obsidian-mind status` — index health, last refresh time, chunk count.

These slash commands are **future** — for now the workflow runs as documented Python entry points.

---

## Steps (when running the install)

### Phase 3a — Install gate
1. Run the `tool-install-check` skill for **each** of:
   - Ollama
   - the Python venv tooling (already on the system if `python3 -m venv` exists)
   - LanceDB (project-local, no global)
2. Surface the proposed install commands to the user. **Wait for explicit approval per tool.**

### Phase 3b — Install
1. `brew install ollama` *(after approval)*
2. `ollama serve` — start the runtime (background).
3. `ollama pull nomic-embed-text`
4. `python3 -m venv ~/AI-Agent-Setup/obsidian-mind/.venv`
5. Activate venv. `pip install lancedb httpx tqdm "mcp[cli]"` *(versions pinned in `pyproject.toml`)*

### Phase 3c — Index
1. Run `python -m obsidian_mind.index --vault ~/AI-Brain/Obsidian-Vault --priority P0`
   - P0 = `AI Setup/`, `04 - Project Helix/`, `05 - AI Workflow/`
2. Validate with five canary queries (set defined in the plan note).
3. If precision feels off, tune the chunker; re-index.
4. Expand to P1 (`03 - Projects/`, `02 - University/`) and P2 (`07 - Resources/`, `06 - Tools & Apps/`).

### Phase 3d — Wire to Claude Code
1. Add the MCP server to user-scope `.mcp.json`:
   ```json
   {
     "mcpServers": {
       "obsidian-mind": {
         "command": "/Users/parthsingh/AI-Agent-Setup/obsidian-mind/.venv/bin/python",
         "args": ["-m", "obsidian_mind.mcp_server"],
         "env": {}
       }
     }
   }
   ```
2. Restart Claude Code. Confirm `obsidian_search` and `obsidian_fetch` tools appear.

### Phase 3e — Council integration
1. Add an `obsidian-memory-lookup` skill (see `skills/obsidian-memory-lookup.md`) that wraps the MCP search.
2. Add a step in `/ai-workflow` that runs the lookup before execution.
3. Log to `AI Setup/04 - Installation Log.md`.

---

## Exclusion policy

Indexer must **never** embed:

- Any file matching `*secret*`, `*key*`, `*token*`, `*.env*` (case-insensitive).
- Files in `.obsidian/`, `00 - Inbox/`, `08 - Archive/`, `graphify-out/`.
- Binary files. Only `.md` and `.canvas` text content.

Before embedding any file, scan content for high-entropy strings that look like API keys (regex: `[A-Za-z0-9_\-]{32,}` with a high entropy threshold) — if found, skip the file and write a warning to the rebuild log.

---

## Retrieval defaults

- Top-k: 8 chunks.
- Re-rank: cosine similarity, no LLM re-ranker in v1.
- **Helix filter:** queries do **not** see `04 - Project Helix/` chunks unless the query is tagged `helix` or includes the term "helix" explicitly.
- Each result includes: full path, heading trail, score, snippet (≤300 chars).

---

## Stop conditions

- Ollama not running → return clear error, do not silently fail.
- Index out of date by > 24 h or > 20 changed files → prompt for refresh.
- A search would expose a file that should have been excluded (post-hoc check) → log + remove from index.
- Vault path changed → halt; require explicit `--vault` override.

---

## Reversibility

```bash
# undo install:
brew uninstall ollama
rm -rf ~/.ollama
rm -rf ~/AI-Brain/Obsidian-Mind/
rm -rf ~/AI-Agent-Setup/obsidian-mind/
# remove the obsidian-mind block from .mcp.json
```

Nothing in the vault changes during install or uninstall.

---

## Related

- Plan: Obsidian `AI Setup/07 - Obsidian Mind and Semantic Memory Plan.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-memory-lookup.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/tool-install-check.md`
