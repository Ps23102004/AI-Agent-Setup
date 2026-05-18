export interface Bm25Params {
  k1: number;
  b: number;
}

/**
 * BM25 relevance score of one document's token bag against the query tokens.
 * The lexical core of the Hybrid RAG retriever.
 */
export function bm25Score(
  queryTokens: string[],
  docTokens: string[],
  df: Record<string, number>,
  totalDocs: number,
  avgDocLen: number,
  params: Bm25Params,
): number {
  if (docTokens.length === 0 || avgDocLen === 0) return 0;
  const tf: Record<string, number> = {};
  for (const t of docTokens) tf[t] = (tf[t] ?? 0) + 1;

  let score = 0;
  const seen = new Set<string>();
  for (const q of queryTokens) {
    if (seen.has(q)) continue;
    seen.add(q);
    const f = tf[q];
    if (!f) continue;
    const n = df[q] ?? 0;
    const idf = Math.log(1 + (totalDocs - n + 0.5) / (n + 0.5));
    const denom = f + params.k1 * (1 - params.b + params.b * (docTokens.length / avgDocLen));
    score += idf * ((f * (params.k1 + 1)) / denom);
  }
  return score;
}
