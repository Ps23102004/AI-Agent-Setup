#!/usr/bin/env node
import { loadConfig } from "./lib/config.js";
import { NoteGraph } from "./lib/graph.js";
import { buildIndex, loadIndex, saveIndex } from "./lib/indexer.js";
import { search } from "./lib/retriever.js";

function out(line: string): void {
  process.stdout.write(`${line}\n`);
}

/**
 * `rag <index [--embeddings] | query <text> | graph <note> | status>` —
 * a read-only Obsidian RAG memory layer. The CLI prints to the terminal for
 * the operator/agent; it never writes to the vault.
 */
async function main(): Promise<void> {
  const cfg = loadConfig();
  const cmd = process.argv[2];
  const rest = process.argv.slice(3);
  const arg = rest.filter((a) => !a.startsWith("--")).join(" ");
  const flags = new Set(rest.filter((a) => a.startsWith("--")));

  if (cmd === "index") {
    const withEmbeddings = flags.has("--embeddings");
    out(
      `indexing vault (allowlist: ${cfg.allowFolders.join(", ") || "all folders"})` +
        `${withEmbeddings ? " + embeddings" : ""} …`,
    );
    const index = await buildIndex(cfg, withEmbeddings);
    const path = saveIndex(cfg, index);
    out(
      `indexed ${index.noteCount} notes, ${index.chunkCount} chunks ` +
        `(embeddings=${index.withEmbeddings}) → ${path}`,
    );
    return;
  }

  if (cmd === "status") {
    const index = loadIndex(cfg);
    if (!index) {
      out("no index — run `rag index`");
      return;
    }
    out(
      `index: ${index.noteCount} notes · ${index.chunkCount} chunks · ` +
        `embeddings=${index.withEmbeddings} · built ${new Date(index.builtAt).toLocaleString()}`,
    );
    return;
  }

  if (cmd === "query") {
    if (!arg) {
      out("usage: rag query <text>");
      process.exit(1);
    }
    const index = loadIndex(cfg);
    if (!index) {
      out("no index — run `rag index` first");
      process.exit(1);
    }
    const resp = await search(index, arg, cfg);
    out(`query: ${arg}`);
    out(
      resp.lowConfidence
        ? "low confidence — results may not answer the query (corrective RAG)"
        : `${resp.results.length} result(s)`,
    );
    for (const r of resp.results) {
      out(`\n  [conf ${r.confidence}] ${r.citation}  (${r.via}, ${r.freshnessDays}d old)`);
      out(`    ${r.snippet}`);
    }
    return;
  }

  if (cmd === "graph") {
    if (!arg) {
      out("usage: rag graph <note title or path>");
      process.exit(1);
    }
    const index = loadIndex(cfg);
    if (!index) {
      out("no index — run `rag index` first");
      process.exit(1);
    }
    const note = index.notes.find(
      (n) => n.relPath === arg || n.title.toLowerCase() === arg.toLowerCase(),
    );
    if (!note) {
      out(`note not found: ${arg}`);
      process.exit(1);
    }
    const { outgoing, incoming } = new NoteGraph(index.notes).links(note.relPath);
    out(`note: ${note.relPath}`);
    out(`  outgoing links (${outgoing.length}): ${outgoing.join(", ") || "none"}`);
    out(`  incoming links (${incoming.length}): ${incoming.join(", ") || "none"}`);
    return;
  }

  out("ai-os-rag — read-only Obsidian RAG memory layer (Phase 3)");
  out("usage: rag <index [--embeddings] | query <text> | graph <note> | status>");
  process.exit(cmd ? 1 : 0);
}

main().catch((err: unknown) => {
  process.stderr.write(`rag fatal: ${(err as Error).message}\n`);
  process.exit(1);
});
