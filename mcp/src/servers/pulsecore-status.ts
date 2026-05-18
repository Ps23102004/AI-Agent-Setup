import { envOr } from "../lib/paths.js";
import { getJson } from "../lib/probe.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const URL = envOr("PULSECORE_URL", "http://localhost:4318");

interface Graph {
  nodes?: { id?: string }[];
  edges?: unknown[];
}

export const server: ServerDef = {
  name: "pulsecore-status",
  version: "0.1.0",
  tools: [
    {
      name: "pulsecore-status.graph",
      kind: "read-only",
      description: "The PulseCore orchestration graph — node and edge counts plus per-node status.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const graph = await getJson<Graph>(`${URL}/api/graph`);
        if (!graph) return { reachable: false, detail: `PulseCore not reachable at ${URL}` };
        return {
          reachable: true,
          nodeCount: graph.nodes?.length ?? 0,
          edgeCount: graph.edges?.length ?? 0,
          nodes: graph.nodes ?? [],
        };
      },
    },
    {
      name: "pulsecore-status.node",
      kind: "read-only",
      description: "Status detail for one PulseCore node by id.",
      inputSchema: {
        type: "object",
        properties: { id: { type: "string", description: "Node id (e.g. gitnexus, openclaw)." } },
        required: ["id"],
      },
      handler: async (args) => {
        const id = String(args.id ?? "");
        const graph = await getJson<{ nodes?: Record<string, unknown>[] }>(`${URL}/api/graph`);
        if (!graph) return { reachable: false, detail: `PulseCore not reachable at ${URL}` };
        const node = (graph.nodes ?? []).find((n) => (n as { id?: string }).id === id);
        return node ?? { error: `node "${id}" not found` };
      },
    },
  ],
};
