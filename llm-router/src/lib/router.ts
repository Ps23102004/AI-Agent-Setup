import type { LlmRouterConfig } from "./config.js";
import { generate } from "./ollama.js";
import { modelChain } from "./registry.js";
import type { AdvisoryResult, RouteRequest } from "./types.js";

const DISCLAIMER =
  "Advisory only — local-LLM output. Must be reviewed by Claude or Codex before any use. " +
  "The local model has no tool authority and applied nothing.";

/**
 * Route a task to a local model, with bounded retries and model fallback.
 * ALWAYS returns an advisory result — the output is a suggestion for review,
 * never an applied action. The router invokes no tools, runs no shell, and
 * triggers no further execution.
 */
export async function route(cfg: LlmRouterConfig, req: RouteRequest): Promise<AdvisoryResult> {
  const prompt = req.prompt.slice(0, cfg.maxPromptChars);
  const chain = modelChain(cfg, req.task);
  const start = Date.now();
  let retries = 0;
  let lastError = "no model attempted";

  for (let modelIndex = 0; modelIndex < chain.length; modelIndex += 1) {
    const model = chain[modelIndex];
    for (let attempt = 0; attempt <= cfg.maxRetries; attempt += 1) {
      if (modelIndex > 0 || attempt > 0) retries += 1;
      const res = await generate(cfg.ollamaUrl, model, prompt, cfg.timeoutMs);
      if (res.ok) {
        return {
          advisory: true,
          disclaimer: DISCLAIMER,
          task: req.task,
          model,
          status: "ok",
          output: res.output,
          retries,
          fallbackUsed: modelIndex > 0,
          durationMs: Date.now() - start,
        };
      }
      lastError = res.error ?? "unknown error";
      if (res.error === "timeout") break; // escalate straight to the fallback model
    }
  }

  return {
    advisory: true,
    disclaimer: DISCLAIMER,
    task: req.task,
    model: chain[0],
    status: "failed",
    output: "",
    retries,
    fallbackUsed: chain.length > 1,
    durationMs: Date.now() - start,
    failureReason: lastError,
  };
}
