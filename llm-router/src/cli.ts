#!/usr/bin/env node
import { loadConfig, TASK_KINDS } from "./lib/config.js";
import { listModels } from "./lib/ollama.js";
import { route } from "./lib/router.js";
import type { TaskKind } from "./lib/types.js";

function out(line: string): void {
  process.stdout.write(`${line}\n`);
}

/**
 * `llm-router <route <task> <prompt> | models | health>` — advisory-only
 * local LLM routing. Output is always advisory; nothing is applied.
 */
async function main(): Promise<void> {
  const cfg = loadConfig();
  const cmd = process.argv[2];

  if (cmd === "health" || cmd === "models") {
    const models = await listModels(cfg.ollamaUrl);
    if (!models) {
      out(`Ollama not reachable at ${cfg.ollamaUrl}`);
      process.exit(1);
    }
    out(`Ollama OK (${cfg.ollamaUrl}) · ${models.length} model(s):`);
    for (const m of models) out(`  ${m.name}`);
    return;
  }

  if (cmd === "route") {
    const task = process.argv[3] as TaskKind;
    const prompt = process.argv.slice(4).join(" ");
    if (!TASK_KINDS.includes(task) || !prompt) {
      out(`usage: llm-router route <${TASK_KINDS.join("|")}> <prompt>`);
      process.exit(1);
    }
    const result = await route(cfg, { task, prompt });
    out(JSON.stringify(result, null, 2));
    return;
  }

  out("ai-os-llm-router — advisory-only local LLM routing (Phase 4)");
  out("usage: llm-router <route <task> <prompt> | models | health>");
  out(`tasks: ${TASK_KINDS.join(", ")}`);
  process.exit(cmd ? 1 : 0);
}

main().catch((err: unknown) => {
  process.stderr.write(`llm-router fatal: ${(err as Error).message}\n`);
  process.exit(1);
});
