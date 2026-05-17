# obsidian-mind

Local semantic-memory layer over the Obsidian vault.

**Phase 3 of the AI setup.** Status: built and operational — indexer, search CLI, and
MCP server are all running. Registered as the `obsidian-mind` MCP server in Claude Code.

---

## Status

| Component                | Status                                                              |
| ------------------------ | ------------------------------------------------------------------- |
| Ollama runtime           | ✅ installed (0.23.2)                                                |
| `nomic-embed-text` model | ✅ pulled (274 MB, ID `0a109f422b47`)                                |
| Project-local venv       | ✅ created at `.venv/` (Python 3.14.4)                               |
| `lancedb`                | ✅ 0.30.2                                                            |
| `httpx`                  | ✅ 0.28.1                                                            |
| `tqdm`                   | ✅ 4.67.3                                                            |
| Indexer (v1)             | ✅ `indexer/chunk.py`, `indexer/embed.py`, `indexer/index.py`        |
| Rebuild CLI              | ✅ `scripts/rebuild.py --folder "<name>"`                            |
| Search CLI               | ✅ `scripts/search.py "<query>" --limit N`                           |
| First indexed folder     | ✅ `AI Setup/` — 8 files, 93 chunks, 0 embed failures (2026-05-10)   |
| MCP server               | ✅ built — `mcp-server/server.py`, registered + connected in Claude Code |
| Indexed folders          | ✅ multi-folder index live (rebuilt 2026-05-16)                       |
| Full vault scan          | ⏳ not run (intentional — folders indexed on demand)                  |

## Quick commands

```bash
# activate the venv
source ~/AI-Agent-Setup/obsidian-mind/.venv/bin/activate

# (re)build the index for one top-level vault folder
python scripts/rebuild.py --folder "AI Setup"

# search
python scripts/search.py "AI Council role routing" --limit 5

# search limited to specific folders
python scripts/search.py "council" --folders "AI Setup" "05 - AI Workflow"

# Helix folder is excluded from search by default; opt in with --helix
```

---

## Layout

```
~/AI-Agent-Setup/obsidian-mind/
├── README.md              ← this file
├── .venv/                 ← project-local Python virtualenv (Python 3.14.4)
├── indexer/               ← chunker, embedder client, index writer
├── mcp-server/            ← MCP stdio server (server.py, tools, cli)
├── memory-db/             ← LanceDB tables (gitignored — regenerable)
├── scripts/               ← rebuild / build_fts / search CLI scripts
└── logs/                  ← rebuild + search logs
```

The Obsidian vault itself is **never written to** by this tool.

---

## Activate the venv

```bash
source ~/AI-Agent-Setup/obsidian-mind/.venv/bin/activate
```

To leave: `deactivate`.

---

## Safety rules (binding)

- **No API keys.** Everything in this project is local. If a future change wants a remote embedder, that's a separate decision.
- **No global pip installs.** Every package lives inside `.venv/`.
- **Read-only on the vault.** The indexer reads `.md` files; it never writes back.
- **Helix isolation.** The indexer respects the Helix-workspace filter — queries do not see `04 - Project Helix/` chunks unless the query is explicitly tagged `helix`.
- **Secrets exclusion.** Files matching `*secret*`, `*key*`, `*token*`, `.env*` are skipped before embedding. A high-entropy regex scan runs on each file as a second line of defense.

---

## Uninstall

```bash
rm -rf ~/AI-Agent-Setup/obsidian-mind/.venv
rm -rf ~/AI-Agent-Setup/obsidian-mind/memory-db/*
# optional, if you also want the model gone:
# brew uninstall ollama && rm -rf ~/.ollama
```

Nothing in the Obsidian vault changes.

---

## Related

- Plan: `~/AI-Brain/Obsidian-Vault/AI Setup/07 - Obsidian Mind and Semantic Memory Plan.md`
- Workflow: `~/AI-Agent-Setup/.claude/workflows/obsidian-semantic-memory.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-memory-lookup.md`
- Install log: `~/AI-Brain/Obsidian-Vault/AI Setup/04 - Installation Log.md`
