/** Metadata for one Obsidian note. */
export interface NoteMeta {
  relPath: string;
  title: string;
  modifiedMs: number;
  tags: string[];
  /** [[wikilink]] targets (by title). */
  links: string[];
}

/** One retrievable chunk — a note section. */
export interface Chunk {
  id: string;
  relPath: string;
  title: string;
  heading: string;
  text: string;
  tokens: string[];
  modifiedMs: number;
  /** Dense embedding — present only when the index was built with --embeddings. */
  embedding?: number[];
}

/** The on-disk RAG index (cached, never written into the vault). */
export interface RagIndex {
  vaultName: string;
  builtAt: number;
  noteCount: number;
  chunkCount: number;
  withEmbeddings: boolean;
  notes: NoteMeta[];
  chunks: Chunk[];
  /** Document frequency per token, for BM25. */
  df: Record<string, number>;
}

export type RetrievalVia = "lexical" | "hybrid" | "graph";

/** One cited retrieval result. */
export interface SearchResult {
  chunkId: string;
  relPath: string;
  title: string;
  heading: string;
  snippet: string;
  /** Human-readable citation: "relPath › heading". */
  citation: string;
  score: number;
  /** Corrective-RAG confidence, 0–1. */
  confidence: number;
  modifiedMs: number;
  freshnessDays: number;
  via: RetrievalVia;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  /** Corrective RAG: true when the best result is below the confidence threshold. */
  lowConfidence: boolean;
  indexBuiltAt: number;
}
