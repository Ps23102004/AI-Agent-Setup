import { readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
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

/**
 * Absolute path of the cached index file. The cache is constrained strictly
 * inside the `rag/` package — a `cacheDir` that would escape the package root
 * (e.g. via `../`) is rejected and falls back to `.cache/`, so the engine can
 * never be redirected to write into the vault or elsewhere.
 */
export function cachePath(cfg: RagConfig): string {
  const root = packageRoot();
  const resolved = resolve(root, cfg.cacheDir, "index.json");
  if (resolved === root || !resolved.startsWith(root + sep)) {
    return join(root, ".cache", "index.json");
  }
  return resolved;
}
