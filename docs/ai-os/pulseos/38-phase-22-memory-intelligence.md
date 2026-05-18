# PulseOS — Phase 22: Memory Intelligence

Phase 22 gives PulseOS a retrieval layer over its OWN repo-local knowledge: the
PulseOS architecture docs, the recorded council runs, and the local-model
feedback. A query is embedded with the local `nomic-embed-text` rail, and the
most relevant memory is surfaced — **cited, advisory, manually applied**.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "no automatic Obsidian writes; no private vault dump; memory output is cited,
  advisory, and manually applied").
- **Posture:** repo-local retrieval; no vault dump; no secrets indexed.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/memory.ts` | The memory model — pure: chunking, cosine + keyword ranking, secrets guard. |
| `lib/pulse/memory.test.ts` | 24 tests. |
| `scripts/pulse-memory.mjs` | `index` / `search` / `status` CLI — the real nomic embedder + retriever. |
| `scripts/pulse-memory.test.ts` | 11 parity + behaviour tests. |
| `components/observer/memory-panel.tsx` | Read-only index-summary panel. |
| `lib/server/observer-source.ts` | Adds the `memorySummary` to the Observer payload. |

## The three memory sources — repo-local only

| Source | What it indexes |
|--------|-----------------|
| `doc` | `docs/ai-os/pulseos/*.md` — the PulseOS architecture docs. |
| `council` | `.pulseos/council-log.jsonl` — one item per recorded council run. |
| `feedback` | `.pulseos/model-invocations.jsonl` — one item per model invocation. |

The indexer reads **no private Obsidian vault**. The "Obsidian retrieval" is
retrieval over the repo's own AI-OS knowledge docs.

## Embeddings — the local nomic rail

`pulse-memory index` embeds every chunk with the local `nomic-embed-text` model
(`POST /api/embeddings`, bounded by a 20 s timeout). `search` embeds the query
and ranks by cosine similarity. If Ollama is unavailable the index still builds
(`embedding: []`) and retrieval **falls back to keyword overlap** — honestly,
never silently. Every result carries a citation (`ref`).

## No secrets indexed — structural

`looksLikeSecret` screens every chunk against API-key / token / `NAME_KEY=value`
shapes; a matching chunk is **excluded** from the index. `validateMemoryItem`
re-applies the guard, so a secret cannot enter the index even via a hand-edited
line. Only the index *summary* (per-source counts) is put in the Observer
payload — never the full index or any embedding vector.

## No automatic writes — structural

`memory.ts` imports nothing from `actions` / `approvals` / `action-gateway`.
`pulse-memory` only reads its sources and writes `.pulseos/memory-index.jsonl`.
Retrieval output is advisory context with a citation; PulseOS writes no note
back — applying memory is a manual operator step.

## Verification (2026-05-18)

- 394 tests pass (was 370; +24). `npm run build` compiles. Observer serves the
  `memorySummary`.
- A **real** index was built: 488 chunks (484 doc, 1 council, 3 feedback), all
  488 embedded with `nomic-embed-text`, 0 excluded by the secrets guard. A
  semantic search ("how does the controlled action kill switch work") returned
  cited results — the Phase 19 + Phase 20 + architecture docs.

## STOP LINE

A fresh Codex review + Parth approval is required before: indexing the private
Obsidian vault, writing a memory note back to any store, or wiring retrieval
output into an executable path. Until then memory is repo-local, read-only,
cited, and advisory.
