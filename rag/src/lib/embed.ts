/**
 * True only for loopback URLs. Embeddings must stay on the local host — note
 * chunks and queries are never sent off-machine.
 */
export function isLocalUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  } catch {
    return false;
  }
}

/**
 * Dense embeddings via Ollama (RAG v2 — the optional vector path of the
 * Hybrid retriever). Used only when embeddings are enabled in rag.config.json.
 * The Ollama `/api/embeddings` call computes a vector; it mutates nothing.
 * Fails closed if the URL is not loopback — vault text never leaves the host.
 */
export async function embedText(
  text: string,
  model: string,
  ollamaUrl: string,
): Promise<number[] | null> {
  if (!isLocalUrl(ollamaUrl)) return null;
  try {
    const res = await fetch(`${ollamaUrl}/api/embeddings`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, prompt: text.slice(0, 8000) }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { embedding?: number[] };
    return Array.isArray(data.embedding) ? data.embedding : null;
  } catch {
    return null;
  }
}

/** Cosine similarity of two equal-length vectors. */
export function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
