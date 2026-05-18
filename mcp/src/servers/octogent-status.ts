import { envOr } from "../lib/paths.js";
import { getJson, probe } from "../lib/probe.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const API = envOr("OCTOGENT_API_URL", "http://localhost:8787");

export const server: ServerDef = {
  name: "octogent-status",
  version: "0.1.0",
  tools: [
    {
      name: "octogent-status.api",
      kind: "read-only",
      description: "Octogent API reachability on :8787. Reports 'dormant' when Octogent is not started.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const r = await probe(`${API}/api/terminal-snapshots`);
        return { reachable: r.ok, state: r.ok ? "online" : "dormant", url: API };
      },
    },
    {
      name: "octogent-status.terminals",
      kind: "read-only",
      description: "Octogent terminal counts grouped by state.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const terminals = await getJson<{ state?: string }[]>(`${API}/api/terminal-snapshots`);
        if (!terminals) return { reachable: false, state: "dormant" };
        const byState: Record<string, number> = {};
        for (const t of terminals) {
          const s = t.state ?? "unknown";
          byState[s] = (byState[s] ?? 0) + 1;
        }
        return { reachable: true, total: terminals.length, byState };
      },
    },
    {
      name: "octogent-status.tentacles",
      kind: "read-only",
      description: "Octogent tentacle (job-container) count.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const tentacles = await getJson<unknown[]>(`${API}/api/deck/tentacles`);
        if (!tentacles) return { reachable: false, state: "dormant" };
        return { reachable: true, total: tentacles.length };
      },
    },
  ],
};
