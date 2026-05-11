# obsidian-mind logs

This directory holds rolling logs from the indexer and the search CLI.

## File formats

- `rebuild-YYYY-MM-DD.log` — one file per UTC-local day. Each rebuild appends a
  block bounded by `--- rebuild start ---` and `--- rebuild end ---` lines.
  Mid-block lines record per-file chunk failures and per-chunk embed failures.
- `search-YYYY-MM-DD.log` — one line per search call:
  `[timestamp] query=<text> limit=<n> helix=<bool> folders=<list> hits=<n>`.

## Retention

No automatic rotation in v1. Old files can be deleted by hand:

```bash
find ~/AI-Agent-Setup/obsidian-mind/logs -name "*.log" -mtime +60 -delete
```

## What is NOT logged

- The full embedding vectors.
- The full contents of any indexed note (only paths and chunk metadata).
- Any value that the secrets-exclusion pipeline flagged (those chunks are dropped
  before the log line is written; only the chunk index and a note path appear).

## Reading a log

```bash
tail -f ~/AI-Agent-Setup/obsidian-mind/logs/rebuild-$(date +%F).log
```
