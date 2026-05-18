import { readdirSync, statSync, type Dirent } from "node:fs";
import { join } from "node:path";

import { adapterConfig } from "@/lib/config";
import type { NodeState, NodeStatus } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { PollingCollector } from "./polling";

const SKIP_DIRS = new Set([".obsidian", ".trash", ".git", "node_modules", ".smart-env"]);
const MAX_FILES = 8000;
const MAX_DEPTH = 8;

/**
 * Read-only Obsidian adapter — METADATA ONLY.
 * Counts markdown files and tracks the newest modified timestamp.
 * Note names, paths, and contents are NEVER read or exposed (Codex Phase 1
 * safety boundary 4). Content search/summary is deferred to Phase 2+.
 */
export class ObsidianAdapter extends PollingCollector {
  private readonly vaultPath: string;
  private status: NodeStatus = { state: "unknown", detail: "not yet scanned", checks: [], links: [] };
  private lastCount?: number;

  constructor() {
    const cfg = adapterConfig("obsidian");
    super(typeof cfg.pollIntervalMs === "number" ? cfg.pollIntervalMs : 30000);
    this.vaultPath = typeof cfg.vaultPath === "string" ? cfg.vaultPath : "";
  }

  getStatus(): NodeStatus {
    return this.status;
  }

  protected async refresh(): Promise<void> {
    if (!this.vaultPath) {
      this.status = {
        state: "offline",
        detail: "Obsidian vault path not configured",
        checks: [{ label: "vault", ok: false, detail: "obsidian.vaultPath not set" }],
        links: [],
      };
      return;
    }

    let isDir = false;
    try {
      isDir = statSync(this.vaultPath).isDirectory();
    } catch {
      isDir = false;
    }
    if (!isDir) {
      this.status = {
        state: "offline",
        detail: `Obsidian vault not found: ${this.vaultPath}`,
        checks: [{ label: "vault", ok: false, detail: "directory not found" }],
        links: [],
      };
      return;
    }

    // Metadata-only scan — count .md files and newest mtime. No names, no content.
    let count = 0;
    let newest = 0;
    let scanned = 0;
    const walk = (dir: string, depth: number): void => {
      if (depth > MAX_DEPTH || scanned >= MAX_FILES) return;
      let entries: Dirent[];
      try {
        entries = readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        if (scanned >= MAX_FILES) return;
        if (entry.name.startsWith(".")) continue;
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name)) walk(full, depth + 1);
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith(".md")) {
          scanned += 1;
          count += 1;
          try {
            const m = statSync(full).mtimeMs;
            if (m > newest) newest = m;
          } catch {
            /* skip unreadable file */
          }
        }
      }
    };
    walk(this.vaultPath, 0);

    this.status = {
      state: "online",
      detail: `Vault reachable · ${count} notes · last modified ${newest ? new Date(newest).toLocaleString() : "unknown"}`,
      checks: [
        { label: "vault", ok: true, detail: this.vaultPath },
        { label: "notes", ok: true, detail: `${count} markdown files (metadata only — contents never read)` },
      ],
      links: [],
    };

    if (this.lastCount !== undefined && this.lastCount !== count) {
      getEventBus().publish({
        source: "obsidian",
        level: "info",
        kind: "vault",
        message: `vault note count changed: ${this.lastCount} -> ${count}`,
      });
    }
    this.lastCount = count;
  }
}
