import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { envOr, repoRoot } from "../lib/paths.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const CLAUDE_FLOW = envOr(
  "RUFLO_CLAUDEFLOW_DIR",
  join(repoRoot(), "tools/orchestration/ruflo/.claude-flow"),
);
const SWARM = envOr("RUFLO_SWARM_DIR", join(repoRoot(), "tools/orchestration/ruflo/.swarm"));

function countJson(dir: string): number {
  if (!existsSync(dir)) return 0;
  try {
    return readdirSync(dir).filter((f) => f.endsWith(".json")).length;
  } catch {
    return 0;
  }
}

export const server: ServerDef = {
  name: "ruflo-status",
  version: "0.1.0",
  tools: [
    {
      name: "ruflo-status.daemon",
      kind: "read-only",
      description: "RuFlo worker-daemon state, read from on-disk telemetry. Reports 'not initialized' honestly.",
      inputSchema: NO_ARGS,
      handler: async () => {
        if (!existsSync(CLAUDE_FLOW)) return { initialized: false, detail: "RuFlo not initialized" };
        const pidFile = join(CLAUDE_FLOW, "daemon.pid");
        let running = false;
        let pid: number | null = null;
        if (existsSync(pidFile)) {
          try {
            const parsed = Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10);
            if (Number.isFinite(parsed)) {
              pid = parsed;
              try {
                process.kill(parsed, 0); // signal 0 = liveness probe only
                running = true;
              } catch {
                running = false;
              }
            }
          } catch {
            /* unreadable pid file */
          }
        }
        return { initialized: true, running, pid };
      },
    },
    {
      name: "ruflo-status.tasks",
      kind: "read-only",
      description: "RuFlo task-record count from .swarm telemetry.",
      inputSchema: NO_ARGS,
      handler: async () => ({ total: countJson(join(SWARM, "tasks")) }),
    },
    {
      name: "ruflo-status.agents",
      kind: "read-only",
      description: "RuFlo swarm agent-record count from .swarm telemetry.",
      inputSchema: NO_ARGS,
      handler: async () => ({ total: countJson(join(SWARM, "agents")) }),
    },
  ],
};
