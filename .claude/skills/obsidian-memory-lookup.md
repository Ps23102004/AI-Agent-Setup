---
name: obsidian-memory-lookup
description: Query the Obsidian Mind semantic memory layer before executing a task. Returns relevant prior notes with paths, headings, and snippets. Use at the start of every /ai-workflow run.
---

# Skill: obsidian-memory-lookup

A retrieval skill. Inputs: a query. Output: a ranked list of relevant Obsidian notes with snippets.

> Backed by the `obsidian-mind` MCP server (Phase 3). Until that server is installed and registered, this skill returns "memory layer not available — falling back to manual `Read` / `Grep`."

---

## When to invoke

- **Start of every `/ai-workflow` task** — look up prior decisions, related work, and existing notes before planning.
- Before writing any new Obsidian note — check whether the topic already exists.
- During Codex review — verify the change aligns with prior decisions logged in the vault.

## Inputs

- `query` (required): natural-language question or topic.
- `k` (optional, default 8): max results.
- `folders` (optional): restrict to a subset (e.g., `["AI Setup", "05 - AI Workflow"]`).
- `helix` (optional, default `false`): set `true` to allow `04 - Project Helix/` chunks in results.

## Backed-by

MCP tool: `obsidian_search(query, k, folders, helix)` exposed by the `obsidian-mind` server.

If the MCP tool is unavailable, fall back to:

1. `Grep` across the vault with the query's most distinctive 1–3 keywords.
2. `Read` the top 3 matches.
3. State explicitly: "Obsidian Mind not available; results are keyword-grep, not semantic."

## Output format

```
Query: <query>
Mode: semantic | keyword-fallback
Results (top <k>):
  1. <path>  [score: 0.xx]
     Heading: <trail like "## Phase 3 / ### Risk checklist">
     Snippet: "<≤300 chars>"
  2. ...
```

If no results: `No relevant notes found in <folders>. Consider widening folders or rephrasing.`

## Default folder set by task type

| Task type    | Default folders                                                                   |
| ------------ | --------------------------------------------------------------------------------- |
| `repo`       | `AI Setup`, `05 - AI Workflow`, `03 - Projects`, project journal if known         |
| `research`   | `AI Setup`, `05 - AI Workflow`, `07 - Resources`, `02 - University`               |
| `content`    | `05 - AI Workflow/Prompts`, `03 - Projects`, `07 - Resources`                     |
| `university` | `02 - University`, `07 - Resources`                                               |
| `gamedev`    | `03 - Projects`, `05 - AI Workflow`                                               |
| `helix`      | `04 - Project Helix` (explicit; set `helix=true`)                                 |
| `personal`   | `AI Setup`, `01 - Dashboard`, `06 - Tools & Apps`                                 |

`00 - Inbox/` and `08 - Archive/` are **always excluded**.

## Rules

- **Read-only.** This skill never writes to the vault or the index.
- **Respect the Helix filter.** Do not pass `helix=true` unless the task is explicitly a Helix task.
- **Quote source paths.** Every recommendation derived from a result must cite the path it came from.
- **No secrets passthrough.** If a returned snippet contains anything resembling a key/token, redact it before showing.

## Boundaries

- Does not modify the index.
- Does not trigger a rebuild — that goes through the `obsidian-semantic-memory` workflow.
- Does not call frontier APIs.

## Related

- Workflow: `~/AI-Agent-Setup/.claude/workflows/obsidian-semantic-memory.md`
- Obsidian: `AI Setup/07 - Obsidian Mind and Semantic Memory Plan.md`
- Skill: `~/AI-Agent-Setup/.claude/skills/obsidian-log.md` (for writing results back to the vault)
