import { bm25Score } from "./bm25.js";
import type { RagConfig } from "./config.js";
import { isLowConfidence, scoreConfidence } from "./corrective.js";
import { cosine, embedText } from "./embed.js";
import { NoteGraph } from "./graph.js";
import { tokenize } from "./tokenize.js";
import type { Chunk, RagIndex, RetrievalVia, SearchResponse, SearchResult } from "./types.js";

/** Squash an unbounded BM25 score into 0–1 for blending with cosine. */
function normalizeLexical(score: number): number {
  return score / (score + 4);
}

function makeSnippet(text: string, queryTokens: string[]): string {
  const lower = text.toLowerCase();
  let pos = -1;
  for (const q of queryTokens) {
    const i = lower.indexOf(q);
    if (i !== -1 && (pos === -1 || i < pos)) pos = i;
  }
  const start = pos === -1 ? 0 : Math.max(0, pos - 60);
  const body = text.slice(start, start + 240).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${body}…`;
}

function freshnessDays(modifiedMs: number): number {
  return Math.round((Date.now() - modifiedMs) / 86_400_000);
}

interface Ranked {
  chunk: Chunk;
  score: number;
  via: RetrievalVia;
}

/**
 * Hybrid + graph + corrective retrieval over the RAG index.
 * - Hybrid RAG: BM25 lexical, blended with dense cosine when embeddings exist.
 * - GraphRAG: results are expanded via [[wikilink]] neighbours.
 * - Corrective RAG: each result carries a confidence; the response is flagged
 *   low-confidence when the best result is weak.
 * Read-only — retrieval never writes anything.
 */
export async function search(
  index: RagIndex,
  query: string,
  cfg: RagConfig,
  limit = 6,
): Promise<SearchResponse> {
  const queryTokens = tokenize(query);
  const avgLen =
    index.chunks.reduce((sum, c) => sum + c.tokens.length, 0) / Math.max(1, index.chunks.length);

  const lexical = index.chunks.map((chunk) => ({
    chunk,
    score: bm25Score(queryTokens, chunk.tokens, index.df, index.chunks.length, avgLen, cfg.bm25),
  }));

  // Optional dense-vector path (RAG v2).
  let vectorScores: Map<string, number> | null = null;
  if (index.withEmbeddings && cfg.embeddings.enabled) {
    const qv = await embedText(query, cfg.embeddings.model, cfg.embeddings.ollamaUrl);
    if (qv) {
      vectorScores = new Map();
      for (const chunk of index.chunks) {
        if (chunk.embedding) vectorScores.set(chunk.id, cosine(qv, chunk.embedding));
      }
    }
  }

  const ranked: Ranked[] = lexical
    .map(({ chunk, score }) => {
      const blended = vectorScores
        ? 0.55 * normalizeLexical(score) + 0.45 * (vectorScores.get(chunk.id) ?? 0)
        : score;
      return { chunk, score: blended, via: (vectorScores ? "hybrid" : "lexical") as RetrievalVia };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  // GraphRAG expansion — pull the best chunk of linked notes.
  const graph = new NoteGraph(index.notes);
  const seedPaths = new Set(ranked.map((r) => r.chunk.relPath));
  const expansions: Ranked[] = [];
  if (ranked.length > 0) {
    for (const np of graph.neighbors([...seedPaths])) {
      if (seedPaths.has(np)) continue;
      const best = lexical
        .filter((l) => l.chunk.relPath === np && l.score > 0)
        .sort((a, b) => b.score - a.score)[0];
      if (best) expansions.push({ chunk: best.chunk, score: best.score * 0.5, via: "graph" });
    }
  }
  expansions.sort((a, b) => b.score - a.score);

  const combined = [...ranked, ...expansions.slice(0, 2)];
  const topScore = combined[0]?.score ?? 0;

  const results: SearchResult[] = combined.map((r) => {
    const coverage =
      queryTokens.length === 0
        ? 0
        : queryTokens.filter((t) => r.chunk.tokens.includes(t)).length / queryTokens.length;
    return {
      chunkId: r.chunk.id,
      relPath: r.chunk.relPath,
      title: r.chunk.title,
      heading: r.chunk.heading,
      snippet: makeSnippet(r.chunk.text, queryTokens),
      citation: `${r.chunk.relPath} › ${r.chunk.heading}`,
      score: Number(r.score.toFixed(4)),
      confidence: Number(scoreConfidence(r.score, topScore, coverage).toFixed(3)),
      modifiedMs: r.chunk.modifiedMs,
      freshnessDays: freshnessDays(r.chunk.modifiedMs),
      via: r.via,
    };
  });

  return {
    query,
    results,
    lowConfidence: isLowConfidence(results, cfg.corrective.minConfidence),
    indexBuiltAt: index.builtAt,
  };
}
