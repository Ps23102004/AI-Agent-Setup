# obsidian-mind / mcp-server

Local MCP-style wrapper around the Obsidian Mind semantic memory layer.

## Status

- ✅ `tools.py` — shared tool implementations (no MCP dependency).
- ✅ `server.py` — MCP server entry point. Requires the `mcp` Python SDK.
- ✅ `cli.py` — SDK-free CLI fallback. Emits JSON; works today.
- ✅ `claude-mcp-config.example.json` — drop-in block for Claude Code's `.mcp.json`.
- ⏳ `mcp[cli]` package — **not installed yet** (awaiting user approval).

The CLI fallback gives Claude Code (and humans) full access to the same surface
*right now* via subprocess. The MCP server is the cleaner long-term integration
once the SDK is approved.

## Tool surface (identical across MCP and CLI)

| Tool | Description |
| --- | --- |
| `search_memory(query, limit=5, mode="hybrid", helix=False)` | Search across all non-Helix folders by default. `mode` ∈ {`dense`, `fts`, `hybrid`}. |
| `search_memory_folder(query, folder, limit=5, mode="hybrid")` | Search a single indexed folder. Passing `04 - Project Helix` is the explicit Helix opt-in. |
| `list_indexed_folders()` | Per-folder chunk + file counts. |
| `memory_status()` | Index health, totals, configuration. |

Result shape:

```json
{
  "rel_path": "AI Setup/03 - Agent Roles.md",
  "folder": "AI Setup",
  "title": "03 - Agent Roles",
  "heading_trail": "03 — Agent Roles / Codex — Planner / Manager / Reviewer",
  "chunk_index": 2,
  "text": "<full chunk text>",
  "snippet": "<first 300 chars>",
  "cosine_distance": 0.3649,
  "bm25_score": null,
  "rrf_score": 0.0325,
  "rank_dense": 1,
  "rank_fts": 2
}
```

Some score fields are `null` depending on which branches contributed.

## CLI fallback — usage today

```bash
PY=~/AI-Agent-Setup/obsidian-mind/.venv/bin/python
CLI=~/AI-Agent-Setup/obsidian-mind/mcp-server/cli.py

# search across non-Helix folders (default hybrid)
$PY $CLI search "AI Council role routing" --limit 5

# search a specific folder
$PY $CLI search-folder "Devtanya" --folder "03 - Projects" --limit 3

# list every indexed folder
$PY $CLI list-folders

# index health
$PY $CLI status

# human-readable output via the existing scripts/search.py
$PY $CLI search "Claude Cursor" --shell
```

## MCP server — install + wire-up *(not run; awaiting user approval)*

### Step 1 — Install the SDK into the existing project venv

```bash
~/AI-Agent-Setup/obsidian-mind/.venv/bin/pip install 'mcp[cli]'
```

This is **project-local only**. No global pip install.

### Step 2 — Register the server with Claude Code

Merge the block from `claude-mcp-config.example.json` into your Claude Code MCP
config. The two supported scopes:

- **User scope**: `~/.claude.json` → add under `mcpServers`.
- **Project scope**: `<repo>/.mcp.json` → same key.

### Step 3 — Restart Claude Code

The four tools should appear as MCP tools (prefixed with the server name, e.g.
`mcp__obsidian-mind__search_memory`).

### Step 4 — Smoke test from Claude

A simple `memory_status` call should return totals matching `scripts/build_fts.py`
output and your install log.

## Safety properties

- **No global installs.** All Python deps live in `.venv/`.
- **No API keys.** Local embedder (Ollama) + local LanceDB.
- **Helix exclusion by default.** `search_memory` filters out `04 - Project Helix`
  unless `helix=True`. `search_memory_folder` only sees Helix if the folder
  argument is exactly `04 - Project Helix` (explicit opt-in).
- **Read-only.** Neither the MCP server nor the CLI fallback writes to the vault
  or the index.

## Uninstall

```bash
~/AI-Agent-Setup/obsidian-mind/.venv/bin/pip uninstall -y mcp
# remove the obsidian-mind entry from your .mcp.json / .claude.json
```

The CLI fallback keeps working without the SDK.
