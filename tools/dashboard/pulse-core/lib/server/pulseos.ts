import { adapterConfig } from "@/lib/config";
import type { NodeCheck, NodeState, NodeStatus } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { PollingCollector } from "./polling";
import { getJson, probe } from "./probe";

interface PulseOsStatus {
  agents?: { state?: string }[];
}

/** Read-only adapter that probes the sibling PulseOS monitoring dashboard (:4317). */
export class PulseOsAdapter extends PollingCollector {
  private readonly url: string;
  private status: NodeStatus = { state: "unknown", detail: "not yet probed", checks: [], links: [] };
  private lastState?: NodeState;

  constructor() {
    const cfg = adapterConfig("pulseos");
    super(typeof cfg.pollIntervalMs === "number" ? cfg.pollIntervalMs : 10000);
    this.url = typeof cfg.url === "string" ? cfg.url : "http://localhost:4317";
  }

  getStatus(): NodeStatus {
    return this.status;
  }

  protected async refresh(): Promise<void> {
    const home = await probe(this.url);
    const checks: NodeCheck[] = [];
    let state: NodeState;
    let detail: string;

    if (home.ok) {
      state = "online";
      checks.push({ label: "dashboard", ok: true, detail: `reachable · HTTP ${home.status} · ${home.latencyMs} ms` });
      const st = await getJson<PulseOsStatus>(`${this.url}/api/status`);
      if (st && Array.isArray(st.agents)) {
        const online = st.agents.filter((a) => a.state === "online").length;
        checks.push({ label: "agents", ok: true, detail: `${online}/${st.agents.length} online` });
        detail = `PulseOS monitoring dashboard online · ${online}/${st.agents.length} agents online`;
      } else {
        detail = "PulseOS monitoring dashboard online";
      }
    } else {
      state = "offline";
      detail = "PulseOS dashboard not reachable";
      checks.push({ label: "dashboard", ok: false, detail: `no response from ${this.url}` });
    }

    this.status = { state, detail, checks, links: [{ label: "Open PulseOS", url: this.url }] };

    if (this.lastState && this.lastState !== state) {
      getEventBus().publish({
        source: "pulseos",
        level: state === "online" ? "ok" : "warn",
        kind: "dashboard",
        message: `PulseOS dashboard ${state}`,
      });
    }
    this.lastState = state;
  }
}
