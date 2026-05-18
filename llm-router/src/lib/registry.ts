import type { LlmRouterConfig } from "./config.js";
import type { TaskKind } from "./types.js";

const DEFAULT_MODEL = "qwen2.5-coder:14b";

/**
 * Ordered model preference for a task — the primary model followed by its
 * fallbacks. Falls back to a default model when a task has no routing entry.
 */
export function modelChain(cfg: LlmRouterConfig, task: TaskKind): string[] {
  const spec = cfg.routing[task];
  if (!spec) return [DEFAULT_MODEL];
  const chain = [spec.primary, ...(spec.fallbacks ?? [])].filter(
    (m) => typeof m === "string" && m.length > 0,
  );
  return chain.length > 0 ? chain : [DEFAULT_MODEL];
}
