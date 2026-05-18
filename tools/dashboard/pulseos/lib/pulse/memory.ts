/**
 * PulseOS — Phase 22: memory intelligence (the pure half).
 *
 * Phase 22 gives PulseOS a retrieval layer over its OWN repo-local knowledge:
 * the PulseOS architecture docs, the recorded council runs, and the local-model
 * feedback. A query is embedded (Phase 15's local `nomic-embed-text` rail) and
 * the most relevant memory is surfaced — **cited, advisory, manually applied**.
 *
 * This module is the pure half — the `MemoryItem` shape, chunking, similarity,
 * ranking, and the secrets guard. The embedding I/O is in `pulse-memory.mjs`.
 *
 * The boundaries — by construction:
 *
 *   - **No private vault dump.** The indexer reads repo-local sources only —
 *     the `docs/ai-os/pulseos` docs and the `.pulseos` council/model logs. It
 *     never reads the private Obsidian vault.
 *   - **No secrets indexed.** `looksLikeSecret` screens every chunk; a chunk
 *     that matches a secret shape is excluded from the index.
 *   - **No automatic writes.** A `MemoryItem` is retrieved and displayed with a
 *     citation (`ref`). PulseOS never writes a note back — applying memory is a
 *     manual operator step.
 *   - Advisory: a retrieval result is context, never an instruction. This
 *     module imports nothing from `actions` / `approvals` / `action-gateway`.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "no automatic Obsidian writes; no private vault dump; memory output is
 * cited, advisory, and manually applied").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

// ── Memory items ────────────────────────────────────────────────────────────

/** Where a memory item came from. */
export const MEMORY_SOURCES = ["doc", "council", "feedback"] as const;
export type MemorySource = (typeof MEMORY_SOURCES)[number];

/**
 * One indexable memory unit — a chunk of repo-local knowledge with a citation.
 * `embedding` is the `nomic-embed-text` vector, or `[]` when the item was
 * indexed without embeddings (keyword-only fallback).
 */
export interface MemoryItem {
  id: string;
  source: MemorySource;
  /** A short human title for the chunk. */
  title: string;
  /** The chunk text — redacted, secret-free. */
  text: string;
  /** The citation — the file path or record id this chunk came from. */
  ref: string;
  /** The embedding vector (length 0 when indexed without embeddings). */
  embedding: number[];
  /** Character length of `text`. */
  chars: number;
}

/** The exact set of allowed `MemoryItem` keys. */
export const MEMORY_ITEM_KEYS = [
  "id",
  "source",
  "title",
  "text",
  "ref",
  "embedding",
  "chars",
] as const;

const MEMORY_SOURCE_SET: ReadonlySet<string> = new Set(MEMORY_SOURCES);
const MEMORY_ITEM_KEY_SET: ReadonlySet<string> = new Set(MEMORY_ITEM_KEYS);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── The secrets guard ───────────────────────────────────────────────────────

/** Patterns that mark a chunk as carrying a secret — never indexed. */
const SECRET_SHAPES: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/,
  /\bxai-[A-Za-z0-9]{16,}\b/,
  /\bAIza[A-Za-z0-9_-]{20,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)\s*[=:]\s*\S{8,}/,
];

/**
 * Whether a chunk looks like it carries a secret. The indexer EXCLUDES any
 * chunk for which this is `true` — no secret is ever embedded or stored. Pure.
 */
export function looksLikeSecret(text: string): boolean {
  return SECRET_SHAPES.some((re) => re.test(text));
}

// ── Chunking ────────────────────────────────────────────────────────────────

/** Default chunk size (characters). */
export const CHUNK_CHARS = 700;

/**
 * Split markdown into chunks at blank lines, packing paragraphs up to
 * `maxChars`. Pure and deterministic — no I/O. A heading travels with the
 * paragraph below it because they pack into the same chunk.
 */
export function chunkMarkdown(text: string, maxChars: number = CHUNK_CHARS): string[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  const chunks: string[] = [];
  let current = "";
  for (const para of paragraphs) {
    if (current.length === 0) {
      current = para;
    } else if (current.length + para.length + 2 <= maxChars) {
      current = `${current}\n\n${para}`;
    } else {
      chunks.push(current);
      current = para;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

// ── Similarity + ranking ────────────────────────────────────────────────────

/**
 * Cosine similarity of two equal-length vectors. Returns 0 for a length
 * mismatch or a zero vector — never throws. Pure.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

const STOP_WORDS: ReadonlySet<string> = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "it", "for", "on", "with", "as", "by", "at",
]);

/** Tokenize text into lowercase content words. Pure. */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

/**
 * A keyword-overlap score in [0, 1] — the fraction of the query's content
 * words that appear in `text`. The fallback when embeddings are unavailable.
 * Pure.
 */
export function keywordScore(query: string, text: string): number {
  const q = tokenize(query);
  if (q.length === 0) return 0;
  const textTokens = new Set(tokenize(text));
  const hits = q.filter((t) => textTokens.has(t)).length;
  return hits / q.length;
}

/** One ranked retrieval result. */
export interface MemoryHit {
  item: MemoryItem;
  score: number;
  /** Which method scored it — embedding cosine, or keyword overlap. */
  method: "embedding" | "keyword";
}

/**
 * Rank memory items against a query. If `queryEmbedding` is non-empty and an
 * item carries an embedding, cosine similarity is used; otherwise the keyword
 * score. Returns the top `topK` hits, score-descending. Pure.
 */
export function rankMemory(
  query: string,
  queryEmbedding: number[],
  items: MemoryItem[],
  topK: number,
): MemoryHit[] {
  const hits: MemoryHit[] = items.map((item) => {
    if (queryEmbedding.length > 0 && item.embedding.length === queryEmbedding.length) {
      return { item, score: cosineSimilarity(queryEmbedding, item.embedding), method: "embedding" };
    }
    return { item, score: keywordScore(query, `${item.title}\n${item.text}`), method: "keyword" };
  });
  return hits
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, topK));
}

// ── Validation ──────────────────────────────────────────────────────────────

export type MemoryItemValidation =
  | { valid: true; item: MemoryItem }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `MemoryItem`: shape, the known-key guard, and the
 * **secrets guard** — an item whose `text` looks like a secret is rejected, so
 * a secret can never enter the index even via a hand-edited line.
 */
export function validateMemoryItem(raw: unknown): MemoryItemValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["memory item is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    if (!MEMORY_ITEM_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 7 MemoryItem fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.source !== "string" || !MEMORY_SOURCE_SET.has(raw.source)) {
    errors.push("source: not one of doc/council/feedback");
  }
  if (typeof raw.title !== "string" || raw.title.length === 0) {
    errors.push("title: missing or empty");
  }
  if (typeof raw.text !== "string" || raw.text.length === 0) {
    errors.push("text: missing or empty");
  } else if (looksLikeSecret(raw.text)) {
    errors.push("text: looks like it carries a secret — excluded from the index");
  }
  if (typeof raw.ref !== "string" || raw.ref.length === 0) {
    errors.push("ref: missing or empty — every memory item must carry a citation");
  }
  if (!Array.isArray(raw.embedding) || !raw.embedding.every((n) => typeof n === "number")) {
    errors.push("embedding: must be a number array (use [] when not embedded)");
  }
  if (typeof raw.chars !== "number" || raw.chars < 0) {
    errors.push("chars: not a non-negative number");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, item: raw as unknown as MemoryItem };
}

/**
 * Parse the JSONL memory index (`.pulseos/memory-index.jsonl`). Read-only and
 * lenient — a line that does not parse, or fails validation (including the
 * secrets guard), is skipped. Pure.
 */
export function parseMemoryIndex(text: string): MemoryItem[] {
  const out: MemoryItem[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateMemoryItem(parsed);
    if (v.valid) out.push(v.item);
  }
  return out;
}

/** Counts of a memory index — items per source, and how many carry an embedding. */
export interface MemorySummary {
  total: number;
  doc: number;
  council: number;
  feedback: number;
  embedded: number;
}

/** Counts of an index — items per source, and how many carry an embedding. */
export function summarizeIndex(items: MemoryItem[]): MemorySummary {
  return {
    total: items.length,
    doc: items.filter((i) => i.source === "doc").length,
    council: items.filter((i) => i.source === "council").length,
    feedback: items.filter((i) => i.source === "feedback").length,
    embedded: items.filter((i) => i.embedding.length > 0).length,
  };
}
