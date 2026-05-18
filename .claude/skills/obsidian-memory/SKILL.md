---
name: obsidian-memory
description: Protocol and safety boundaries for read-only Obsidian memory access — targeted retrieval, citations, no content dumping, no browser exposure.
---

# Obsidian Memory (read-only protocol)

Obsidian is the long-term project-memory vault. This skill defines SAFE access.
It is a protocol/safety skill — not a second implementation of memory tooling.

## Safety boundaries

- **Read-only.** Never write to the vault except the install log / project
  journals via the explicit logging workflow.
- **No mass dumping.** Never load the whole vault into a prompt. Use targeted
  file search, recent notes, or relevant notes only.
- **No browser exposure.** Note *contents* must never be surfaced to a dashboard
  or browser. Metadata only (counts, relative paths, timestamps).
- **No secrets.** Never read or echo files that may hold credentials.

## Retrieval protocol

1. Search for relevant notes by topic / recency.
2. Read only the notes that matter to the task.
3. Summarize, with **citations** (note path + section).
4. Log which notes were used.

## Related

- `.claude/skills/obsidian-log.md` (legacy logging skill)
- `docs/ai-os/rag-architecture-map.md` (where Obsidian fits in the RAG layer)
