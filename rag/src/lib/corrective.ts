import type { SearchResult } from "./types.js";

/**
 * Corrective RAG — a per-result confidence score (0–1) blending the result's
 * relative score with how much of the query it actually covers.
 */
export function scoreConfidence(score: number, topScore: number, queryCoverage: number): number {
  const relative = topScore > 0 ? score / topScore : 0;
  // 60% relative score, 40% query-term coverage
  const c = 0.6 * relative + 0.4 * queryCoverage;
  return Math.max(0, Math.min(1, c));
}

/**
 * Corrective RAG flag — true when the best result is below the confidence
 * threshold, i.e. retrieval likely did not answer the query.
 */
export function isLowConfidence(results: SearchResult[], minConfidence: number): boolean {
  if (results.length === 0) return true;
  return (results[0]?.confidence ?? 0) < minConfidence;
}
