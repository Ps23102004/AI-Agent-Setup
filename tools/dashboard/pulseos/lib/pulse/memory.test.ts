import { describe, expect, it } from "vitest";

import {
  MEMORY_ITEM_KEYS,
  chunkMarkdown,
  cosineSimilarity,
  keywordScore,
  looksLikeSecret,
  parseMemoryIndex,
  rankMemory,
  summarizeIndex,
  validateMemoryItem,
  type MemoryItem,
} from "./memory";

const ITEM: MemoryItem = {
  id: "mem:1",
  source: "doc",
  title: "Phase 15 — model adapter",
  text: "the model adapter bounds every call with a timeout and an output cap",
  ref: "docs/ai-os/pulseos/31-phase-15-model-invocation.md",
  embedding: [],
  chars: 64,
};

describe("looksLikeSecret — the secrets guard", () => {
  it("flags api-key and NAME_KEY=value shapes", () => {
    expect(looksLikeSecret("token sk-abcdef0123456789ABCDEF here")).toBe(true);
    expect(looksLikeSecret("OPENAI_API_KEY=sk-very-secret-value")).toBe(true);
    expect(looksLikeSecret("xai-ABCDEFGHIJ0123456789")).toBe(true);
  });

  it("does not flag ordinary documentation text", () => {
    expect(looksLikeSecret("the council runtime plans a coding task")).toBe(false);
  });
});

describe("chunkMarkdown", () => {
  it("packs paragraphs into chunks within the size bound", () => {
    const md = ["# Heading", "para one.", "para two is here.", "para three."].join("\n\n");
    const chunks = chunkMarkdown(md, 40);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(60);
  });

  it("returns one chunk for short text", () => {
    expect(chunkMarkdown("a short note")).toEqual(["a short note"]);
  });
});

describe("cosineSimilarity", () => {
  it("is 1 for identical vectors and 0 for orthogonal", () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it("is 0 for a length mismatch or empty vector — never throws", () => {
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
    expect(cosineSimilarity([], [])).toBe(0);
  });
});

describe("keywordScore", () => {
  it("scores the fraction of query words present", () => {
    expect(keywordScore("model adapter timeout", "the model adapter has a timeout")).toBeCloseTo(1);
    expect(keywordScore("council runtime", "the model adapter")).toBe(0);
  });
});

describe("rankMemory", () => {
  const items: MemoryItem[] = [
    { ...ITEM, id: "a", text: "the council runtime plans a task and routes it" },
    { ...ITEM, id: "b", text: "the model adapter caps output and bounds the timeout" },
    { ...ITEM, id: "c", text: "the phone transport is dry-run only" },
  ];

  it("ranks by keyword overlap when no embeddings exist", () => {
    const hits = rankMemory("model adapter timeout", [], items, 2);
    expect(hits[0].item.id).toBe("b");
    expect(hits[0].method).toBe("keyword");
  });

  it("ranks by embedding cosine when query + items carry vectors", () => {
    const embedded: MemoryItem[] = [
      { ...ITEM, id: "x", embedding: [1, 0, 0] },
      { ...ITEM, id: "y", embedding: [0, 1, 0] },
    ];
    const hits = rankMemory("q", [0.9, 0.1, 0], embedded, 2);
    expect(hits[0].item.id).toBe("x");
    expect(hits[0].method).toBe("embedding");
  });

  it("drops zero-score items and respects topK", () => {
    expect(rankMemory("council", [], items, 1)).toHaveLength(1);
    expect(rankMemory("nonexistentword", [], items, 5)).toHaveLength(0);
  });
});

describe("validateMemoryItem", () => {
  it("accepts a well-formed item", () => {
    expect(validateMemoryItem(ITEM).valid).toBe(true);
    expect(MEMORY_ITEM_KEYS).toHaveLength(7);
  });

  it("rejects an item whose text looks like a secret", () => {
    const r = validateMemoryItem({ ...ITEM, text: "API_KEY=sk-abcdef0123456789ABCDEF" });
    expect(r.valid).toBe(false);
  });

  it("rejects a missing citation (ref)", () => {
    expect(validateMemoryItem({ ...ITEM, ref: "" }).valid).toBe(false);
  });

  it("rejects an unknown source and a bad embedding", () => {
    expect(validateMemoryItem({ ...ITEM, source: "vault" }).valid).toBe(false);
    expect(validateMemoryItem({ ...ITEM, embedding: "x" }).valid).toBe(false);
  });
});

describe("parseMemoryIndex + summarizeIndex", () => {
  it("keeps valid items, skips junk and secret-tainted lines", () => {
    const log = [
      JSON.stringify(ITEM),
      "junk",
      JSON.stringify({ ...ITEM, id: "mem:2", text: "sk-abcdef0123456789ABCDEF leaked" }),
      JSON.stringify({ ...ITEM, id: "mem:3", source: "council" }),
    ].join("\n");
    const items = parseMemoryIndex(log);
    expect(items.map((i) => i.id)).toEqual(["mem:1", "mem:3"]);
  });

  it("summarizeIndex counts per source and embedded", () => {
    const s = summarizeIndex([
      { ...ITEM, id: "1", source: "doc", embedding: [1] },
      { ...ITEM, id: "2", source: "council", embedding: [] },
    ]);
    expect(s.total).toBe(2);
    expect(s.doc).toBe(1);
    expect(s.council).toBe(1);
    expect(s.embedded).toBe(1);
  });
});
