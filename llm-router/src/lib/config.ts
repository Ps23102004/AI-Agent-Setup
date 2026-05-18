import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import type { RouteSpec, TaskKind } from "./types.js";

export interface LlmRouterConfig {
  ollamaUrl: string;
  timeoutMs: number;
  maxRetries: number;
  maxPromptChars: number;
  routing: Record<string, RouteSpec>;
}

export const TASK_KINDS: TaskKind[] = [
  "code-assist",
  "reasoning",
  "plan",
  "critique",
  "summarize",
  "classify",
  "draft",
];

/** The `llm-router/` package root — two levels up from `dist/lib/config.js`. */
export function packageRoot(): string {
  return resolve(dirname(fileURLToPath(import.meta.url)), "../..");
}

/** Load llm-router.config.json from the package root. Never throws. */
export function loadConfig(): LlmRouterConfig {
  let raw: Partial<LlmRouterConfig> = {};
  try {
    raw = JSON.parse(
      readFileSync(join(packageRoot(), "llm-router.config.json"), "utf8"),
    ) as Partial<LlmRouterConfig>;
  } catch {
    /* fall through to defaults */
  }
  return {
    ollamaUrl: raw.ollamaUrl ?? "http://localhost:11434",
    timeoutMs: raw.timeoutMs ?? 120_000,
    maxRetries: raw.maxRetries ?? 2,
    maxPromptChars: raw.maxPromptChars ?? 24_000,
    routing: raw.routing ?? {},
  };
}
