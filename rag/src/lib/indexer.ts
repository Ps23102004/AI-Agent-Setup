import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  type Dirent,
} from "node:fs";
import { dirname, join } from "node:path";

import { cachePath, type RagConfig } from "./config.js";
import { embedText } from "./embed.js";
import { tokenize } from "./tokenize.js";
import type { Chunk, NoteMeta, RagIndex } from "./types.js";

function parseFrontmatter(text: string): { fm: Record<string, string>; body: string } {
  if (!text.startsWith("---\n")) return { fm: {}, body: text };
  const end = text.indexOf("\n---", 4);
  if (end === -1) return { fm: {}, body: text };
  const fm: Record<string, string> = {};
  for (const line of text.slice(4, end).split("\n")) {
    const m = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (m) fm[m[1]] = m[2].trim();
  }
  return { fm, body: text.slice(end + 4) };
}

function extractTags(fm: Record<string, string>, body: string): string[] {
  const tags = new Set<string>();
  if (typeof fm.tags === "string") {
    for (const t of fm.tags.replace(/[[\]]/g, "").split(",")) {
      const v = t.trim();
      if (v) tags.add(v);
    }
  }
  for (const m of body.matchAll(/(?:^|\s)#([A-Za-z0-9_/-]{2,})/g)) tags.add(m[1]);
  return [...tags];
}

function extractLinks(body: string): string[] {
  const links = new Set<string>();
  for (const m of body.matchAll(/\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]/g)) {
    const t = m[1].trim();
    if (t) links.add(t);
  }
  return [...links];
}

function splitSections(body: string): { heading: string; text: string }[] {
  const sections: { heading: string; text: string }[] = [];
  let heading = "(intro)";
  let buf: string[] = [];
  const flush = (): void => {
    const text = buf.join("\n").trim();
    if (text) sections.push({ heading, text });
    buf = [];
  };
  for (const line of body.split("\n")) {
    const h = line.match(/^#{1,6}\s+(.+)$/);
    if (h) {
      flush();
      heading = h[1].trim();
    } else {
      buf.push(line);
    }
  }
  flush();
  return sections;
}

/** True if relPath is inside one of the allowlisted folders (or allow is empty). */
function inAllowedFolder(relPath: string, allow: string[]): boolean {
  if (allow.length === 0) return true;
  return allow.some((f) => relPath === f || relPath.startsWith(`${f}/`));
}

/**
 * Build the RAG index from the vault. READ-ONLY: reads note files and stats,
 * never writes to the vault. Only allowlisted folders are indexed; excluded
 * folder names are skipped everywhere.
 */
export async function buildIndex(cfg: RagConfig, withEmbeddings: boolean): Promise<RagIndex> {
  const vault = cfg.vaultPath;
  const exclude = new Set(cfg.excludeFolders);
  const notes: NoteMeta[] = [];
  const chunks: Chunk[] = [];
  let scanned = 0;

  const walk = (dir: string, depth: number): void => {
    if (depth > 10 || scanned > 12000) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".") || exclude.has(entry.name)) continue;
      const full = join(dir, entry.name);
      const rel = full.slice(vault.length + 1);
      if (entry.isDirectory()) {
        if (rel.includes("/") || inAllowedFolder(rel, cfg.allowFolders)) walk(full, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        if (!inAllowedFolder(rel, cfg.allowFolders)) continue;
        scanned += 1;
        try {
          const raw = readFileSync(full, "utf8");
          const modifiedMs = statSync(full).mtimeMs;
          const { fm, body } = parseFrontmatter(raw);
          const title = entry.name.replace(/\.md$/i, "");
          notes.push({
            relPath: rel,
            title,
            modifiedMs,
            tags: extractTags(fm, body),
            links: extractLinks(body),
          });
          splitSections(body).forEach((section, i) => {
            const text = section.text.slice(0, 4000);
            chunks.push({
              id: `${rel}#${i}`,
              relPath: rel,
              title,
              heading: section.heading,
              text,
              tokens: tokenize(`${title} ${section.heading} ${text}`),
              modifiedMs,
            });
          });
        } catch {
          /* skip unreadable note */
        }
      }
    }
  };
  walk(vault, 0);

  const df: Record<string, number> = {};
  for (const chunk of chunks) {
    for (const token of new Set(chunk.tokens)) df[token] = (df[token] ?? 0) + 1;
  }

  let withEmb = false;
  if (withEmbeddings && cfg.embeddings.enabled) {
    for (const chunk of chunks) {
      const vector = await embedText(
        `${chunk.title} ${chunk.heading}\n${chunk.text}`,
        cfg.embeddings.model,
        cfg.embeddings.ollamaUrl,
      );
      if (vector) chunk.embedding = vector;
    }
    withEmb = chunks.some((c) => Array.isArray(c.embedding));
  }

  return {
    vaultName: vault.split("/").pop() ?? "vault",
    builtAt: Date.now(),
    noteCount: notes.length,
    chunkCount: chunks.length,
    withEmbeddings: withEmb,
    notes,
    chunks,
    df,
  };
}

/** Persist the index to the package cache directory (never the vault). */
export function saveIndex(cfg: RagConfig, index: RagIndex): string {
  const path = cachePath(cfg);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(index));
  return path;
}

/** Load the cached index, or null if none exists. */
export function loadIndex(cfg: RagConfig): RagIndex | null {
  const path = cachePath(cfg);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as RagIndex;
  } catch {
    return null;
  }
}
