import { envOr } from "../lib/paths.js";
import { getJson, probe } from "../lib/probe.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const URL = envOr("PULSEOS_URL", "http://localhost:4317");

interface PulseOsStatus {
  agents?: { id?: string; state?: string }[];
  host?: unknown;
}

export const server: ServerDef = {
  name: "pulseos-status",
  version: "0.1.0",
  tools: [
    {
      name: "pulseos-status.status",
      kind: "read-only",
      description:
        "PulseOS monitoring dashboard — reachability, per-agent health snapshot, and host metrics.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const home = await probe(URL);
        if (!home.ok) return { reachable: false, detail: `PulseOS not reachable at ${URL}` };
        const status = await getJson<PulseOsStatus>(`${URL}/api/status`);
        return {
          reachable: true,
          agents: (status?.agents ?? []).map((a) => ({ id: a.id, state: a.state })),
          host: status?.host ?? null,
        };
      },
    },
  ],
};
