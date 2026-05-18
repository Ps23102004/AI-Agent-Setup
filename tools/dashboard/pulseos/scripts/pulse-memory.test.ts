import { describe, expect, it } from "vitest";

import {
  CHUNK_CHARS as TS_CHUNK,
  MEMORY_ITEM_KEYS as TS_KEYS,
  MEMORY_SOURCES as TS_SOURCES,
  chunkMarkdown as tsChunk,
  cosineSimilarity as tsCosine,
  keywordScore as tsKeyword,
  looksLikeSecret as tsSecret,
  rankMemory as tsRank,
  validateMemoryItem as tsValidate,
  type MemoryItem,
} from "../lib/pulse/memory";
import {
  CHUNK_CHARS,
  MEMORY_INDEX_PATH,
  MEMORY_ITEM_KEYS,
  MEMORY_SOURCES,
  chunkMarkdown,
  cosineSimilarity,
  keywordScore,
  looksLikeSecret,
  parseMemoryIndex,
  rankMemory,
  validateMemoryItem,
  writeMemoryIndex,
} from "./pulse-memory.mjs";

const ITEM: MemoryItem = {
  id: "mem:doc:0",
  source: "doc",
  title: "Phase 22 — memory intelligence",
  text: "the memory index is built over repo-local docs, council runs, and feedback",
  ref: "docs/ai-os/pulseos/38-phase-22-memory-intelligence.md",
  embedding: [],
  chars: 74,
};

describe("pulse-memory ↔ memory.ts parity (drift fails here)", () => {
  it("sources, keys, and chunk size match", () => {
    expect([...MEMORY_SOURCES].sort()).toEqual([...TS_SOURCES].sort());
    expect([...MEMORY_ITEM_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect(CHUNK_CHARS).toBe(TS_CHUNK);
  });

  it("looksLikeSecret + chunkMarkdown agree with the canonical module", () => {
    for (const s of ["sk-abcdef0123456789ABCDEF", "ordinary docs text", "API_KEY=sk-xxxxxxxxxxxxxx"]) {
      expect(looksLikeSecret(s)).toBe(tsSecret(s));
    }
    const md = ["# H", "para one.", "para two.", "para three is longer."].join("\n\n");
    expect(chunkMarkdown(md, 30)).toEqual(tsChunk(md, 30));
  });

  it("cosineSimilarity + keywordScore agree", () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBe(tsCosine([1, 2, 3], [1, 2, 3]));
    expect(keywordScore("memory index", "the memory index")).toBe(
      tsKeyword("memory index", "the memory index"),
    );
  });

  it("rankMemory + validateMemoryItem agree", () => {
    const items: MemoryItem[] = [
      { ...ITEM, id: "a", text: "council runtime plans a task" },
      { ...ITEM, id: "b", text: "memory index over repo docs" },
    ];
    expect(rankMemory("memory index", [], items, 2)).toEqual(tsRank("memory index", [], items, 2));
    for (const c of [ITEM, { ...ITEM, ref: "" }, { ...ITEM, text: "sk-abcdef0123456789ABCDEF" }]) {
      expect(validateMemoryItem(c).valid).toBe(tsValidate(c).valid);
    }
  });
});

describe("pulse-memory — index helpers", () => {
  it("excludes a secret-bearing item from validation", () => {
    expect(validateMemoryItem(ITEM).valid).toBe(true);
    expect(validateMemoryItem({ ...ITEM, text: "OPENAI_API_KEY=sk-abcdef0123456789" }).valid).toBe(
      false,
    );
  });

  it("parseMemoryIndex round-trips a JSONL index", () => {
    const log = [JSON.stringify(ITEM), "junk", JSON.stringify({ ...ITEM, id: "mem:doc:1" })].join(
      "\n",
    );
    expect(parseMemoryIndex(log).map((i) => i.id)).toEqual(["mem:doc:0", "mem:doc:1"]);
  });

  it("points the memory index at the git-ignored .pulseos dir", () => {
    expect(MEMORY_INDEX_PATH).toMatch(/[/\\]\.pulseos[/\\]memory-index\.jsonl$/);
  });

  it("writeMemoryIndex refuses a path outside .pulseos/", () => {
    expect(() => writeMemoryIndex([ITEM], "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
