import { readdirSync, statSync, type Dirent } from "node:fs";
import { join } from "node:path";

import { envOr, expandHome } from "../lib/paths.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const VAULT = expandHome(envOr("OBSIDIAN_VAULT", "/Users/parthsingh/AI-Brain/Obsidian-Vault"));
const SKIP = new Set([".obsidian", ".trash", ".git", "node_modules", ".smart-env"]);

interface NoteMeta {
  relPath: string;
  modifiedMs: number;
}

/**
 * Metadata-only vault scan. Reads directory listings and file stats only —
 * note CONTENTS are never opened. Returns counts, relative paths, and
 * modified times.
 */
function scanVault(): { count: number; newest: number; notes: NoteMeta[] } {
  const notes: NoteMeta[] = [];
  let count = 0;
  let newest = 0;
  let scanned = 0;
  const walk = (dir: string, depth: number): void => {
    if (depth > 8 || scanned > 8000) return;
    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (scanned > 8000) return;
      if (entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP.has(entry.name)) walk(full, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        scanned += 1;
        count += 1;
        try {
          const m = statSync(full).mtimeMs;
          if (m > newest) newest = m;
          notes.push({ relPath: full.slice(VAULT.length + 1), modifiedMs: m });
        } catch {
          /* skip unreadable file */
        }
      }
    }
  };
  walk(VAULT, 0);
  return { count, newest, notes };
}

export const server: ServerDef = {
  name: "obsidian-memory",
  version: "0.1.0",
  tools: [
    {
      name: "obsidian-memory.metadata",
      kind: "read-only",
      description:
        "Obsidian vault metadata — markdown note count and newest modified time. Note contents are never read.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const s = scanVault();
        return {
          vaultName: VAULT.split("/").pop(),
          noteCount: s.count,
          lastModifiedMs: s.newest || null,
        };
      },
    },
    {
      name: "obsidian-memory.recent",
      kind: "read-only",
      description:
        "Most recently modified vault notes — relative paths and modified times only. Note contents are never read. (Content search is Phase 3.)",
      inputSchema: {
        type: "object",
        properties: { limit: { type: "number", description: "Max notes to return (default 15)." } },
      },
      handler: async (args) => {
        const limit = typeof args.limit === "number" && args.limit > 0 ? Math.min(args.limit, 100) : 15;
        const s = scanVault();
        const notes = [...s.notes].sort((a, b) => b.modifiedMs - a.modifiedMs).slice(0, limit);
        return { count: notes.length, notes };
      },
    },
  ],
};
