import { adapterConfig } from "@/lib/config";
import type { NodeCheck, NodeState, NodeStatus } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { PollingCollector } from "./polling";
import { getJson, probe } from "./probe";

interface OctTerminal {
  state?: string;
}
interface OctTentacle {
  status?: string;
}

/**
 * Read-only Octogent adapter. Octogent has a real HTTP API on :8787 but is
 * dormant until installed + built + started. Phase 1 reads ONLY the read-only
 * GET endpoints (terminal-snapshots, deck/tentacles) — no terminal creation,
 * no control APIs. When the API is unreachable the node state is `dormant`.
 */
export class OctogentAdapter extends PollingCollector {
  private readonly apiUrl: string;
  private status: NodeStatus = { state: "unknown", detail: "not yet probed", checks: [], links: [] };
  private lastState?: NodeState;

  constructor() {
    const cfg = adapterConfig("octogent");
    super(typeof cfg.pollIntervalMs === "number" ? cfg.pollIntervalMs : 10000);
    this.apiUrl = typeof cfg.apiUrl === "string" ? cfg.apiUrl : "http://localhost:8787";
  }

  getStatus(): NodeStatus {
    return this.status;
  }

  protected async refresh(): Promise<void> {
    const reach = await probe(`${this.apiUrl}/api/terminal-snapshots`);
    const checks: NodeCheck[] = [];
    let state: NodeState;
    let detail: string;

    if (!reach.ok) {
      state = "dormant";
      detail = "Octogent dormant — API not running (needs install + build + start)";
      checks.push({ label: `API ${this.apiUrl}`, ok: false, detail: "not reachable — Octogent dormant" });
      this.status = { state, detail, checks, links: [] };
    } else {
      const terminals = (await getJson<OctTerminal[]>(`${this.apiUrl}/api/terminal-snapshots`)) ?? [];
      const tentacles = (await getJson<OctTentacle[]>(`${this.apiUrl}/api/deck/tentacles`)) ?? [];
      const running = terminals.filter(
        (t) => t.state === "live" || t.state === "idle" || t.state === "queued",
      ).length;
      const stale = terminals.filter((t) => t.state === "stale").length;
      const stopped = terminals.filter((t) => t.state === "stopped" || t.state === "exited").length;
      state = "online";
      detail = `Octogent online · ${terminals.length} terminals · ${tentacles.length} tentacles`;
      checks.push({ label: `API ${this.apiUrl}`, ok: true, detail: `reachable · ${reach.latencyMs} ms` });
      checks.push({
        label: "terminals",
        ok: true,
        detail: `${terminals.length} total · ${running} running · ${stale} stale · ${stopped} stopped`,
      });
      checks.push({ label: "tentacles", ok: true, detail: `${tentacles.length} job containers` });
      this.status = { state, detail, checks, links: [{ label: "Octogent API", url: this.apiUrl }] };
    }

    if (this.lastState && this.lastState !== state) {
      getEventBus().publish({
        source: "octogent",
        level: state === "online" ? "ok" : "info",
        kind: "octogent",
        message: `Octogent ${state}`,
      });
    }
    this.lastState = state;
  }
}
