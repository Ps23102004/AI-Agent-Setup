import assert from "node:assert/strict";
import test from "node:test";

import { bm25Score } from "./lib/bm25.js";
import { cachePath, packageRoot, type RagConfig } from "./lib/config.js";
import { cosine, isLocalUrl } from "./lib/embed.js";
import { NoteGraph } from "./lib/graph.js";
import { search } from "./lib/retriever.js";
import { tokenize } from "./lib/tokenize.js";
import type { Chunk, NoteMeta, RagIndex } from "./lib/types.js";

const CFG: RagConfig = {
  vaultPath: "",
  allowFolders: [],
  excludeFolders: [],
  cacheDir: ".cache",
  embeddings: { enabled: false, model: "x", ollamaUrl: "x" },
  corrective: { minConfidence: 0.28 },
  bm25: { k1: 1.5, b: 0.75 },
  freshnessStaleDays: 120,
};

function mkIndex(): RagIndex {
  const now = Date.now();
  const notes: NoteMeta[] = [
    { relPath: "a.md", title: "GitNexus", modifiedMs: now, tags: [], links: ["PulseCore"] },
    { relPath: "b.md", title: "PulseCore", modifiedMs: now, tags: [], links: [] },
    { relPath: "c.md", title: "Cooking", modifiedMs: now, tags: [], links: [] },
  ];
  const raw = [
    { id: "a.md#0", relPath: "a.md", title: "GitNexus", heading: "Overview", text: "GitNexus is the code graph and blast radius tool for the repo." },
    { id: "b.md#0", relPath: "b.md", title: "PulseCore", heading: "Overview", text: "PulseCore is the live orchestration graph dashboard." },
    { id: "c.md#0", relPath: "c.md", title: "Cooking", heading: "Pasta", text: "Boil water then add salt and pasta." },
  ];
  const chunks: Chunk[] = raw.map((r) => ({
    ...r,
    modifiedMs: now,
    tokens: tokenize(`${r.title} ${r.heading} ${r.text}`),
  }));
  const df: Record<string, number> = {};
  for (const c of chunks) for (const t of new Set(c.tokens)) df[t] = (df[t] ?? 0) + 1;
  return {
    vaultName: "v",
    builtAt: now,
    noteCount: 3,
    chunkCount: 3,
    withEmbeddings: false,
    notes,
    chunks,
    df,
  };
}

test("tokenize drops stopwords and very short tokens", () => {
  const toks = tokenize("The GitNexus code graph is a tool");
  assert.ok(toks.includes("gitnexus"));
  assert.ok(!toks.includes("the"));
  assert.ok(!toks.includes("a"));
});

test("bm25 ranks the relevant chunk highest", () => {
  const idx = mkIndex();
  const q = tokenize("code graph blast radius");
  const avg = idx.chunks.reduce((s, c) => s + c.tokens.length, 0) / idx.chunks.length;
  const ranked = idx.chunks
    .map((c) => ({ id: c.id, s: bm25Score(q, c.tokens, idx.df, 3, avg, CFG.bm25) }))
    .sort((a, b) => b.s - a.s);
  assert.equal(ranked[0].id, "a.md#0");
});

test("search returns cited results with freshness and confidence", async () => {
  const resp = await search(mkIndex(), "orchestration graph dashboard", CFG);
  assert.ok(resp.results.length > 0);
  const top = resp.results[0];
  assert.equal(top.relPath, "b.md");
  assert.ok(top.citation.includes("b.md"));
  assert.equal(typeof top.confidence, "number");
  assert.equal(typeof top.freshnessDays, "number");
});

test("corrective RAG flags a nonsense query as low confidence", async () => {
  const resp = await search(mkIndex(), "xyzzy quux wholly unrelated", CFG);
  assert.equal(resp.lowConfidence, true);
});

test("GraphRAG expands results via [[wikilink]] neighbours", () => {
  const graph = new NoteGraph(mkIndex().notes);
  assert.ok(graph.neighbors(["a.md"]).includes("b.md"), "a.md links PulseCore (b.md)");
});

test("cosine similarity basics", () => {
  assert.equal(cosine([1, 0], [1, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
});

test("isLocalUrl accepts only loopback hosts (codex hardening)", () => {
  assert.equal(isLocalUrl("http://localhost:11434"), true);
  assert.equal(isLocalUrl("http://127.0.0.1:11434"), true);
  assert.equal(isLocalUrl("http://[::1]:11434"), true);
  assert.equal(isLocalUrl("http://evil.example.com/api"), false);
  assert.equal(isLocalUrl("http://10.0.0.5:11434"), false);
  assert.equal(isLocalUrl("not a url"), false);
});

test("cachePath is constrained inside the package (codex hardening)", () => {
  const root = packageRoot();
  const safe = cachePath({ ...CFG, cacheDir: ".cache" });
  assert.ok(safe.startsWith(root), "normal cacheDir stays under the package root");
  // a traversal cacheDir must NOT escape the package root
  const malicious = cachePath({ ...CFG, cacheDir: "../../../../AI-Brain/Obsidian-Vault" });
  assert.ok(malicious.startsWith(root), "traversal cacheDir is rejected and stays under the package root");
});
