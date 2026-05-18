import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export interface RagConfig {
  vaultPath: string;
  allowFolders: string[];
  excludeFolders: string[];
  cacheDir: string;
  embeddings: { enabled: boolean; model: string; ollamaUrl: string };
  corrective: { minConfidence: number };
  bm25: { k1: number; b: number };
  freshnessStaleDays: number;
}

/** The `rag/` package root — two levels up from `dist/lib/config.js`. */
export function packageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../..");
}

/** Load rag.config.json from the package root. Never throws. */
export function loadConfig(): RagConfig {
  let raw: Partial<RagConfig> = {};
  try {
    raw = JSON.parse(readFileSync(join(packageRoot(), "rag.config.json"), "utf8")) as Partial<RagConfig>;
  } catch {
    /* fall through to defaults */
  }
  return {
    vaultPath: raw.vaultPath ?? "",
    allowFolders: raw.allowFolders ?? [],
    excludeFolders: raw.excludeFolders ?? [],
    cacheDir: raw.cacheDir ?? ".cache",
    embeddings: {
      enabled: raw.embeddings?.enabled ?? false,
      model: raw.embeddings?.model ?? "nomic-embed-text",
      ollamaUrl: raw.embeddings?.ollamaUrl ?? "http://localhost:11434",
    },
    corrective: { minConfidence: raw.corrective?.minConfidence ?? 0.28 },
    bm25: { k1: raw.bm25?.k1 ?? 1.5, b: raw.bm25?.b ?? 0.75 },
    freshnessStaleDays: raw.freshnessStaleDays ?? 120,
  };
}

/** Absolute path of the cached index file (inside the package, never the vault). */
export function cachePath(cfg: RagConfig): string {
  return join(packageRoot(), cfg.cacheDir, "index.json");
}
