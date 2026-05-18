# ai-os-rag — Read-Only RAG Memory Layer (Phase 3)

The AI-OS memory layer: a read-only retrieval engine over the Obsidian vault.
Phase 3 of the Codex-approved campaign.

> **Read-only.** The engine reads vault notes and stats; it **never writes to
> the vault**. The index is cached inside this package (`.cache/`, gitignored),
> not in the vault. Only allowlisted folders are indexed.

## What it does

- **Indexer** — walks the allowlisted vault folders, parses frontmatter, tags,
  `[[wikilinks]]`, and `##`-section chunks; builds a BM25 document-frequency
  index. Excluded folders are never read.
- **Hybrid RAG** — BM25 lexical retrieval, optionally blended with dense cosine
  similarity when embeddings are enabled (RAG v2).
- **GraphRAG** — results are expanded one hop along the `[[wikilink]]` note
  graph.
- **Corrective RAG** — every result carries a confidence score; a response is
  flagged `lowConfidence` when the best result is weak.
- **Citations + freshness** — every result has a `relPath › heading` citation
  and an age in days.

## Usage

```bash
cd rag
npm install
npm run build

node dist/cli.js index                 # build the index (lexical)
node dist/cli.js index --embeddings     # also compute Ollama embeddings (RAG v2)
node dist/cli.js query "<text>"         # retrieve cited results
node dist/cli.js graph "<note>"         # show a note's links / backlinks
node dist/cli.js status                 # index freshness
npm test                                # run the test suite
```

## Configuration — `rag.config.json`

- `vaultPath` — the Obsidian vault.
- `allowFolders` — **allowlist**: only these folders are indexed.
- `excludeFolders` — folder names never read (private/personal stay out).
- `embeddings` — off by default; enable for the dense-vector path.
- `corrective.minConfidence` — the low-confidence threshold.
- `cacheDir` — cache location (inside this package).

## Scope (Phase 3)

In scope: read-only indexing and retrieval — Hybrid (lexical + optional
vector), Graph, and Corrective RAG, with citations and freshness.

Deferred (Phase 3 extensions): Multimodal retrieval (images / PDFs) and
PageIndex-style long-PDF navigation. The retriever is structured so additional
retrievers slot in. No automatic Obsidian writes — ever.
