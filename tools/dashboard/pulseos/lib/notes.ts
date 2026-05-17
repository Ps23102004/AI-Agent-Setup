import { readdirSync, statSync, type Dirent } from "node:fs";
import { basename, join } from "node:path";

import type { NoteEntry, NotesResult } from "./types";

// Directories never worth scanning for notes.
const SKIP_DIRS = new Set([".obsidian", ".trash", ".git", "node_modules", ".smart-env"]);

const MAX_FILES = 8000;
const MAX_DEPTH = 8;

/**
 * List the most-recently-modified markdown files in the Obsidian vault.
 *
 * READ-ONLY: only directory listings and file stats are used — note contents
 * are never opened, so nothing sensitive leaves the vault. Never throws;
 * unreadable directories are skipped silently.
 */
export function listRecentNotes(vaultPath: string | undefined, limit = 12): NotesResult {
  if (!vaultPath || vaultPath.startsWith("REPLACE_ME")) {
    return {
      available: false,
      reason: "Obsidian vault path is not set in pulseos.config.json.",
      notes: [],
    };
  }

  try {
    if (!statSync(vaultPath).isDirectory()) {
      return { available: false, vaultPath, reason: "Configured vaultPath is not a directory.", notes: [] };
    }
  } catch {
    return { available: false, vaultPath, reason: `Vault path not found: ${vaultPath}`, notes: [] };
  }

  const vaultName = basename(vaultPath);
  const found: NoteEntry[] = [];
  let scanned = 0;

  function walk(dir: string, depth: number): void {
    if (depth > MAX_DEPTH || scanned >= MAX_FILES) return;

    let entries: Dirent[];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable directory — skip
    }

    for (const entry of entries) {
      if (scanned >= MAX_FILES) return;
      if (entry.name.startsWith(".")) continue;
      const full = join(dir, entry.name);

      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        walk(full, depth + 1);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
        scanned += 1;
        try {
          const st = statSync(full);
          const relPath = full.slice((vaultPath as string).length + 1);
          const relNoExt = relPath.replace(/\.md$/i, "");
          found.push({
            name: entry.name,
            path: full,
            relPath,
            modifiedMs: st.mtimeMs,
            sizeBytes: st.size,
            obsidianUri: `obsidian://open?vault=${encodeURIComponent(vaultName)}&file=${encodeURIComponent(relNoExt)}`,
          });
        } catch {
          // stat failed — skip this file
        }
      }
    }
  }

  walk(vaultPath, 0);
  found.sort((a, b) => b.modifiedMs - a.modifiedMs);

  return { available: true, vaultPath, notes: found.slice(0, limit), scanned };
}
