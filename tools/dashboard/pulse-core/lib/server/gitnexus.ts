import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { adapterConfig } from "@/lib/config";
import type { NodeCheck, NodeState, NodeStatus } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { repoRoot } from "./paths";
import { PollingCollector } from "./polling";
import { getJson, probe } from "./probe";

interface GitNexusInfo {
  version?: string;
}
interface GitNexusMeta {
  indexedAt?: string;
  lastCommit?: string;
  stats?: Record<string, number>;
}

/** Read-only GitNexus adapter: probes the `gitnexus serve` HTTP API and reads .gitnexus/meta.json. */
export class GitNexusAdapter extends PollingCollector {
  private readonly serveUrl: string;
  private readonly metaPath: string;
  private status: NodeStatus = { state: "unknown", detail: "not yet probed", checks: [], links: [] };
  private lastState?: NodeState;

  constructor() {
    const cfg = adapterConfig("gitnexus");
    super(typeof cfg.pollIntervalMs === "number" ? cfg.pollIntervalMs : 15000);
    this.serveUrl = typeof cfg.serveUrl === "string" ? cfg.serveUrl : "http://localhost:4747";
    this.metaPath = join(repoRoot(), ".gitnexus", "meta.json");
  }

  getStatus(): NodeStatus {
    return this.status;
  }

  protected async refresh(): Promise<void> {
    const checks: NodeCheck[] = [];
    const health = await probe(`${this.serveUrl}/api/health`);

    const serveState: "healthy" | "hung" | "down" = health.ok
      ? "healthy"
      : health.error === "timeout"
        ? "hung"
        : "down";

    if (serveState === "healthy") {
      const info = await getJson<GitNexusInfo>(`${this.serveUrl}/api/info`);
      const version = info?.version;
      checks.push({
        label: "graph server",
        ok: true,
        detail: `healthy${version ? ` · v${version}` : ""} · ${health.latencyMs} ms`,
      });
    } else if (serveState === "hung") {
      checks.push({ label: "graph server", ok: false, detail: "not responding within timeout (possibly hung)" });
    } else {
      checks.push({ label: "graph server", ok: false, detail: "not running (CLI / MCP mode)" });
    }

    let indexPresent = false;
    let indexDetail = "no .gitnexus index";
    if (existsSync(this.metaPath)) {
      try {
        const meta = JSON.parse(readFileSync(this.metaPath, "utf8")) as GitNexusMeta;
        const s = meta.stats ?? {};
        indexPresent = true;
        indexDetail = `${s.nodes ?? 0} symbols · ${s.edges ?? 0} relations`;
        checks.push({ label: "repo index", ok: true, detail: indexDetail });
      } catch {
        checks.push({ label: "repo index", ok: false, detail: "meta.json unreadable" });
      }
    } else {
      checks.push({ label: "repo index", ok: false, detail: indexDetail });
    }

    let state: NodeState;
    let detail: string;
    if (serveState === "healthy") {
      state = "online";
      detail = `Graph server healthy · ${indexPresent ? indexDetail : "no index"}`;
    } else if (serveState === "hung") {
      state = "degraded";
      detail = "Graph server not responding (possibly hung)";
    } else if (indexPresent) {
      state = "idle";
      detail = `Graph server not running · index present (${indexDetail})`;
    } else {
      state = "offline";
      detail = "Graph server not running and no index found";
    }

    this.status = { state, detail, checks, links: [{ label: "GitNexus serve", url: this.serveUrl }] };

    if (this.lastState && this.lastState !== state) {
      getEventBus().publish({
        source: "gitnexus",
        level: state === "online" ? "ok" : state === "offline" ? "warn" : "info",
        kind: "serve",
        message: `graph server ${serveState}`,
      });
    }
    this.lastState = state;
  }
}
