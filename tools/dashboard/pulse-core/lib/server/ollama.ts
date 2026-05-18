import { adapterConfig } from "@/lib/config";
import type { NodeCheck, NodeState, NodeStatus } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { PollingCollector } from "./polling";
import { getJson } from "./probe";

interface OllamaTags {
  models?: { name?: string }[];
}

/**
 * Read-only Local LLM (Ollama) adapter — Phase 1 is STATUS ONLY.
 * Lists available models via GET /api/tags. No /api/chat, no delegation,
 * no prompts sent — that is deferred to Phase 2 per the Codex review.
 */
export class OllamaAdapter extends PollingCollector {
  private readonly baseUrl: string;
  private status: NodeStatus = { state: "unknown", detail: "not yet probed", checks: [], links: [] };
  private lastState?: NodeState;

  constructor() {
    const cfg = adapterConfig("ollama");
    super(typeof cfg.pollIntervalMs === "number" ? cfg.pollIntervalMs : 15000);
    this.baseUrl = typeof cfg.baseUrl === "string" ? cfg.baseUrl : "http://localhost:11434";
  }

  getStatus(): NodeStatus {
    return this.status;
  }

  protected async refresh(): Promise<void> {
    const tags = await getJson<OllamaTags>(`${this.baseUrl}/api/tags`);
    const checks: NodeCheck[] = [];
    let state: NodeState;
    let detail: string;

    if (tags && Array.isArray(tags.models)) {
      const names = tags.models
        .map((m) => m.name)
        .filter((n): n is string => typeof n === "string" && n.length > 0);
      state = "online";
      detail = `Ollama API responding · ${names.length} model(s) available`;
      checks.push({ label: "Ollama API", ok: true, detail: `${this.baseUrl}/api/tags` });
      checks.push({
        label: "models",
        ok: names.length > 0,
        detail: names.length > 0 ? names.join(", ") : "no models pulled",
      });
      checks.push({ label: "delegation", ok: false, detail: "deferred to Phase 2 (status only in Phase 1)" });
    } else {
      state = "offline";
      detail = "Ollama API not responding";
      checks.push({ label: "Ollama API", ok: false, detail: `no response from ${this.baseUrl}` });
    }

    this.status = { state, detail, checks, links: [{ label: "Ollama API", url: this.baseUrl }] };

    if (this.lastState && this.lastState !== state) {
      getEventBus().publish({
        source: "local-llm",
        level: state === "online" ? "ok" : "warn",
        kind: "ollama",
        message: `Ollama API ${state}`,
      });
    }
    this.lastState = state;
  }
}
