---
name: rag-architecture
description: Map of RAG variants used in the AI OS memory layer and where each fits. Use when designing retrieval over Obsidian notes, code, or documents.
---

# RAG Architecture

Retrieval strategies for the AI-OS memory layer (Phase 3). This skill is the
quick map — the full write-up is `docs/ai-os/rag-architecture-map.md`.

| Variant | Where it fits |
|---------|---------------|
| **Hybrid RAG** | Notes / docs — BM25 keyword + embeddings, recency-weighted. |
| **GraphRAG** | Relationship questions — Obsidian links + GitNexus code graph. |
| **Agentic RAG** | Multi-step research — an agent plans retrieval iteratively. |
| **Corrective RAG** | Confidence checks — verify and repair low-confidence retrieval. |
| **Multimodal RAG** | Screenshots, PDFs, images. |
| **PageIndex / vectorless RAG** | Long structured PDFs — navigate by document structure, no vectors. |

## Rules

- Every retrieval result carries **citations** (source + section) and a
  **freshness** check.
- Retrieval output is advisory — never an automatic write to memory.

## Phase 2A status

Documentation only. The RAG memory layer is **Phase 3**.
