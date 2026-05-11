---
name: memory-search-tool
description: Query the Obsidian Mind semantic memory layer before starting any task. Returns relevant prior notes (paths, headings, snippets) so Claude doesn't redo work that's already documented in the vault. Use at the start of every /ai-workflow run.
---

# Skill: memory-search-tool

A retrieval skill. Backed by the local Obsidian Mind index (LanceDB + Ollama).
Two transports — pick whichever is available:

1. **MCP transport** (preferred, once the SDK is installed): tool names
   `mcp__obsidian-mind__search_memory`, `mcp__obsidian-mind__search_memory_folder`,
   `mcp__obsidian-mind__list_indexed_folders`, `mcp__obsidian-mind__memory_status`.
2. **CLI fallback** (works today, no SDK needed): subprocess
   `~/AI-Agent-Setup/obsidian-mind/.venv/bin/python ~/AI-Agent-Setup/obsidian-mind/mcp-server/cli.py <subcommand>`.

If MCP tools are present, use them. Otherwise invoke the CLI via the `Bash` tool.

---

## When to invoke

- **Start of every `/ai-workflow` task** — look up prior decisions, related work, and existing notes before planning.
- Before authoring any new Obsidian note — check whether the topic already exists.
- During Codex review — verify the proposed change aligns with prior decisions logged in the vault.
- Before recommending any tool / pattern that might already be in the install log.

If the user is doing something completely off-vault (e.g. a sandbox experiment with no project history), this skill is optional.

---

## Available tools

### `search_memory(query, limit=5, mode="hybrid", helix=False)`

- `query`: natural-language string.
- `limit`: max results (default 5; raise to 10 for broad surveys).
- `mode`: `"dense"` (cosine), `"fts"` (BM25), or `"hybrid"` (RRF-fused; **default**).
- `helix`: **only set True when the task is explicitly a Helix task.** Default excludes `04 - Project Helix`.

### `search_memory_folder(query, folder, limit=5, mode="hybrid")`

- Restrict to one folder. Passing `"04 - Project Helix"` is the explicit Helix opt-in.

### `list_indexed_folders()`

- Per-folder chunk / file counts. Use to check coverage before assuming something is missing.

### `memory_status()`

- Index health: row count, file count, folder list, embedder config, whether Helix is indexed.

---

## CLI fallback usage (Bash)

```bash
PY=~/AI-Agent-Setup/obsidian-mind/.venv/bin/python
CLI=~/AI-Agent-Setup/obsidian-mind/mcp-server/cli.py

$PY $CLI search "AI Council role routing" --limit 5
$PY $CLI search "Devtanya" --mode hybrid --limit 3
$PY $CLI search-folder "Air Quality" --folder "03 - Projects" --limit 3
$PY $CLI list-folders
$PY $CLI status

# human-readable text output (delegates to scripts/search.py)
$PY $CLI search "Claude Cursor" --shell
```

Output is JSON by default — easy to parse, easy to quote back to the user.

---

## How Claude Code should use memory search **before** repo work

Plug this into the `/ai-workflow` Step 4 ("Obsidian lookup"), in this order:

1. **`memory_status()`** — confirm the index is alive and current. If `rows == 0` or DB path is missing, surface the error and stop.
2. **`search_memory(<task description>, limit=8)`** — broad sweep with hybrid retrieval. Look for prior decisions, similar past tasks, install-log entries.
3. **If the task is in a known project area** — also call `search_memory_folder(<query>, folder=<area>, limit=5)`:
   - Repo work in a Helix repo → `folder="04 - Project Helix"` *(explicit opt-in)*.
   - Project work tied to a journal → `folder="03 - Projects"`.
   - University coursework → `folder="02 - University"`.
4. **Quote the top 3–5 hits** back to the user in a short block before proceeding. Format:

   ```
   Prior context (from Obsidian Mind):
     1. <rel_path>  — <heading_trail>
        "<snippet>"
     2. ...
   ```

5. **Use the results to shape the plan, not just to demonstrate retrieval.** If a prior decision is relevant, follow it (or explicitly note that you're deviating and why).
6. **Log** the query + top hits to the project journal via the `obsidian-log` skill once the work is done — this keeps the memory growing.

### Helix discipline

- Default queries **must** exclude Helix. The CLI / MCP enforce this structurally, but Claude should also not pass `--helix` / `helix=True` unless the task is explicitly Helix-scoped.
- If a non-Helix query surfaces something that looks Helix-related, that's a bug — surface it and stop, do not paper over.

---

## Failure modes

- **Index DB missing** → `memory_status()` raises. Fix: run `scripts/rebuild.py` against the relevant folder.
- **FTS index missing** → hybrid mode silently degrades to dense-only (CLI/MCP both handle this). Fix: run `scripts/build_fts.py`.
- **Ollama not running** → embed calls fail with a ConnectError. Fix: `ollama serve` (or restart the Ollama app).
- **Empty results** → first try `--mode fts` (keyword-exact); then widen the query; then verify via `list-folders` that the area is actually indexed.

---

## Boundaries

- Read-only. This skill never writes to the vault or the index.
- Does not trigger a rebuild — that goes through `scripts/rebuild.py`.
- Does not call frontier APIs.
- Does not bypass the Helix exclusion default.

---

## Related

- Project: `~/AI-Agent-Setup/obsidian-mind/` (indexer, scripts, mcp-server)
- Obsidian plan: `AI Setup/07 - Obsidian Mind and Semantic Memory Plan.md`
- Helix opt-in plan: `AI Setup/08 - Helix Opt-In Plan.md`
- Related skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md` (for writing results back to the vault)
- Related workflow: `~/AI-Agent-Setup/.claude/workflows/obsidian-semantic-memory.md`
- Related workflow: `~/AI-Agent-Setup/.claude/workflows/ai-workflow.md` (calls this skill in Step 4)
