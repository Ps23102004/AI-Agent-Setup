---
description: Ingest a source into the Obsidian vault as curated knowledge
argument-hint: [source: file, URL, export, or topic]
---

Ingest into the Obsidian vault: $ARGUMENTS

## Principle
Raw transcripts/exports stay **out** of the vault graph — they bloat it and
break backlinks. The vault holds **distilled, linked** notes only.

## Steps
1. **Orient** — run `ai-ingest` for the pipeline + key paths.
2. **Identify** the source type: export · doc · paper · transcript · URL.
3. **Triage** — land raw material in `00 - Inbox/`; archive bulky raw exports
   outside the vault.
4. **Curate** — write distilled note(s):
   - `source:` frontmatter recording provenance + curate date
   - one idea per note, clear title
   - wikilinks to related notes
5. **Place & link** — file under the right area (`07 - Wiki`, `09 - Resources`,
   `10 - SOPs`, …) and link from the Dashboard / a source index.
6. **Reindex** — `ai-models reindex "<folder>"` so semantic search sees it.
7. **Confirm** — list what was created and where.

Detailed contract: `prompts/knowledge-ingest.md`. Never write secrets into the
vault; scan curated notes for credentials before saving.
