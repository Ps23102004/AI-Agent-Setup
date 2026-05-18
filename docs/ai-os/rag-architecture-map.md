# RAG Architecture Map

How retrieval-augmented generation fits the AI OS memory layer. The memory
layer itself is **Phase 3** — this document is the design map; Phase 2A ships
it as documentation only.

## Two memory sources

- **Obsidian** — long-term *project* memory: decisions, architecture notes,
  operating procedures, reviewed knowledge.
- **GitNexus** — *codebase* memory: symbols, call graph, execution flows,
  impact / blast radius.

A retrieval request may draw on either or both.

## RAG variants and where each fits

### Hybrid RAG
Keyword/BM25 + dense embeddings, recency-weighted, with source attribution.
**Fits:** everyday retrieval over Obsidian notes and `docs/`. The default for
"what do my notes say about X". Phase 3 (RAG v1 → v3).

### GraphRAG
Retrieval over a graph of entities and relationships rather than flat chunks.
**Fits:** relationship questions — "how does the AI Council route a `helix`
task", "what connects PulseCore and OpenClaw". Uses Obsidian `[[links]]` plus
GitNexus code-graph concepts. Phase 3 (RAG v4).

### Agentic RAG
An agent plans retrieval iteratively — searches, reads, refines, searches
again — instead of one fixed query. **Fits:** multi-step research tasks where
the answer needs several hops. Phase 3+, used by research workflows.

### Corrective RAG
Retrieved context is scored for relevance/confidence; low-confidence results
trigger re-retrieval or a fallback before generation. **Fits:** confidence
checking — avoids answering from weak or stale context. A quality gate layered
on Hybrid/Graph RAG in Phase 3.

### Multimodal RAG
Retrieval over images, screenshots, and PDFs (not just text). **Fits:**
screenshots of dashboards, design images, scanned/visual PDFs. A later Phase 3
extension once text RAG is solid.

### PageIndex / vectorless RAG
Navigates long, structured PDFs by their actual structure (table of contents,
sections, pages) instead of vector chunks. **Fits:** long structured documents
— specs, manuals, papers — where chunking loses structure. A targeted Phase 3
extension for document-heavy retrieval.

## Cross-cutting rules

- Every retrieval result carries **citations** (source note/file + section)
  and a **freshness** signal (when the source was last modified).
- Retrieval output is **advisory** — it never triggers an automatic write to
  memory. Memory writes are a separate, governed step.
- **No mass-dumping** the vault into a prompt; targeted retrieval only.
- **No private/excluded vault paths** are indexed; **no raw note contents** are
  surfaced to a browser/dashboard (see `obsidian-memory` MCP server).

## Sequencing

| RAG capability | Roadmap phase |
|----------------|---------------|
| Keyword / BM25 over notes (v1) | Phase 3 |
| Local embeddings (v2) | Phase 3 |
| Hybrid + recency + attribution (v3) | Phase 3 |
| GraphRAG — Obsidian links + GitNexus (v4) | Phase 3 |
| Corrective RAG quality gate | Phase 3 |
| Agentic RAG (multi-step research) | Phase 3+ |
| Multimodal RAG | Phase 3 extension |
| PageIndex / vectorless RAG | Phase 3 extension |

See `all-phase-roadmap.md` Phase 3.
