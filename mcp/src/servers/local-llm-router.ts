import { envOr } from "../lib/paths.js";
import { getJson } from "../lib/probe.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const BASE = envOr("OLLAMA_URL", "http://localhost:11434");

interface OllamaTags {
  models?: { name?: string; size?: number }[];
}

export const server: ServerDef = {
  name: "local-llm-router",
  version: "0.1.0",
  tools: [
    {
      name: "local-llm-router.models",
      kind: "read-only",
      description:
        "Local Ollama models available for advisory delegation. Inventory only — no model is invoked (delegation is Phase 4).",
      inputSchema: NO_ARGS,
      handler: async () => {
        const tags = await getJson<OllamaTags>(`${BASE}/api/tags`);
        if (!tags) return { reachable: false, detail: `Ollama not reachable at ${BASE}` };
        const models = (tags.models ?? [])
          .map((m) => ({ name: m.name, sizeBytes: m.size }))
          .filter((m) => typeof m.name === "string");
        return { reachable: true, count: models.length, models };
      },
    },
  ],
};
