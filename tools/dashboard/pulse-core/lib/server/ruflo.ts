import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { adapterConfig } from "@/lib/config";
import type { NodeCheck, NodeState, NodeStatus } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { fromAppDir } from "./paths";
import { PollingCollector } from "./polling";

/**
 * Read-only RuFlo adapter. RuFlo exposes no runtime API, so this reads its
 * on-disk telemetry (.claude-flow / .swarm). Phase 1 is a file-telemetry node
 * only — no init, no daemon start/stop, no task creation. Uninitialized RuFlo
 * reports `dormant` honestly (not `degraded`).
 */
export class RufloAdapter extends PollingCollector {
  private readonly claudeFlowDir: string;
  private readonly swarmDir: string;
  private status: NodeStatus = { state: "unknown", detail: "not yet checked", checks: [], links: [] };
  private lastState?: NodeState;

  constructor() {
    const cfg = adapterConfig("ruflo");
    super(typeof cfg.pollIntervalMs === "number" ? cfg.pollIntervalMs : 8000);
    this.claudeFlowDir = fromAppDir(
      typeof cfg.claudeFlowDir === "string" ? cfg.claudeFlowDir : "../../orchestration/ruflo/.claude-flow",
    );
    this.swarmDir = fromAppDir(
      typeof cfg.swarmDir === "string" ? cfg.swarmDir : "../../orchestration/ruflo/.swarm",
    );
  }

  getStatus(): NodeStatus {
    return this.status;
  }

  private countJson(dir: string): number {
    if (!existsSync(dir)) return 0;
    try {
      return readdirSync(dir).filter((f) => f.endsWith(".json")).length;
    } catch {
      return 0;
    }
  }

  protected async refresh(): Promise<void> {
    const cfInit = existsSync(this.claudeFlowDir);
    const swInit = existsSync(this.swarmDir);
    const checks: NodeCheck[] = [];
    let state: NodeState;
    let detail: string;

    if (!cfInit && !swInit) {
      state = "dormant";
      detail = "RuFlo not initialized — no .claude-flow / .swarm telemetry";
      checks.push({ label: "telemetry dirs", ok: false, detail: "not initialized (run `ruflo init`)" });
      this.status = { state, detail, checks, links: [] };
    } else {
      // daemon liveness — read-only signal-0 check (does not signal the process)
      let daemonRunning = false;
      const pidFile = join(this.claudeFlowDir, "daemon.pid");
      if (existsSync(pidFile)) {
        try {
          const pid = Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10);
          if (Number.isFinite(pid)) {
            try {
              process.kill(pid, 0);
              daemonRunning = true;
            } catch {
              daemonRunning = false;
            }
          }
        } catch {
          /* unreadable pid file */
        }
      }
      const taskCount = this.countJson(join(this.swarmDir, "tasks"));
      const agentCount = this.countJson(join(this.swarmDir, "agents"));

      state = daemonRunning ? "online" : "idle";
      detail = daemonRunning
        ? `RuFlo daemon running · ${agentCount} agents · ${taskCount} tasks`
        : `RuFlo initialized · daemon stopped · ${taskCount} tasks`;
      checks.push({ label: "telemetry dirs", ok: true, detail: "initialized" });
      checks.push({ label: "daemon", ok: daemonRunning, detail: daemonRunning ? "running" : "stopped" });
      checks.push({ label: "tasks", ok: true, detail: `${taskCount} task records · ${agentCount} agent records` });
      this.status = { state, detail, checks, links: [] };
    }

    if (this.lastState && this.lastState !== state) {
      getEventBus().publish({
        source: "ruflo",
        level: "info",
        kind: "ruflo",
        message: `RuFlo ${state}`,
      });
    }
    this.lastState = state;
  }
}
