import { openclawReadRpc } from "../lib/openclaw-ws.js";
import { envOr } from "../lib/paths.js";
import { NO_ARGS, type ServerDef } from "../lib/types.js";

const WS = envOr("OPENCLAW_WS_URL", "ws://127.0.0.1:18789");

/* eslint-disable @typescript-eslint/no-explicit-any -- gateway RPC payloads are dynamic */

export const server: ServerDef = {
  name: "openclaw-status",
  version: "0.1.0",
  tools: [
    {
      name: "openclaw-status.gateway",
      kind: "read-only",
      description: "OpenClaw gateway connection state and server version (read-only WS handshake).",
      inputSchema: NO_ARGS,
      handler: async () => {
        const r = await openclawReadRpc(WS, []);
        return { connected: r.connected, serverVersion: r.serverVersion ?? null, error: r.error ?? null };
      },
    },
    {
      name: "openclaw-status.channels",
      kind: "read-only",
      description: "OpenClaw channel inventory and running state.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const r = await openclawReadRpc(WS, ["channels.status"]);
        if (!r.connected) return { connected: false, error: r.error ?? null };
        const cs = r.results["channels.status"] as any;
        const obj = (cs?.channels ?? {}) as Record<string, any>;
        const order: string[] = Array.isArray(cs?.channelOrder) ? cs.channelOrder : Object.keys(obj);
        return {
          connected: true,
          channels: order.map((id) => ({
            id,
            configured: Boolean(obj[id]?.configured),
            running: Boolean(obj[id]?.running),
          })),
        };
      },
    },
    {
      name: "openclaw-status.sessions",
      kind: "read-only",
      description: "OpenClaw active session and configured agent counts.",
      inputSchema: NO_ARGS,
      handler: async () => {
        const r = await openclawReadRpc(WS, ["sessions.list", "agents.list"]);
        if (!r.connected) return { connected: false, error: r.error ?? null };
        const se = r.results["sessions.list"] as any;
        const ag = r.results["agents.list"] as any;
        return {
          connected: true,
          sessions:
            typeof se?.count === "number"
              ? se.count
              : Array.isArray(se?.sessions)
                ? se.sessions.length
                : 0,
          agents: Array.isArray(ag?.agents) ? ag.agents.length : 0,
        };
      },
    },
  ],
};

/* eslint-enable @typescript-eslint/no-explicit-any */
