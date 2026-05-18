import { existsSync, readFileSync } from "node:fs";

import { expandHome } from "./paths.js";

/* eslint-disable @typescript-eslint/no-explicit-any -- gateway JSON-RPC frames are dynamic */

export interface OpenClawRpcResult {
  connected: boolean;
  serverVersion?: string;
  results: Record<string, unknown>;
  error?: string;
}

/**
 * Allowlist of OpenClaw gateway RPC methods this adapter may call. Every entry
 * is a read-only / status RPC. The adapter fails closed on anything else, so
 * it cannot be misused to call a mutating RPC even by a future caller.
 */
const READ_ONLY_RPC = new Set<string>([
  "channels.status",
  "sessions.list",
  "agents.list",
  "skills.status",
  "health",
  "status",
  "system-presence",
]);

/** Read the OpenClaw gateway shared token at runtime. Never logged or returned. */
function readGatewayToken(): string | undefined {
  try {
    const path = expandHome(process.env.OPENCLAW_CONFIG ?? "~/.openclaw/openclaw.json");
    if (!existsSync(path)) return undefined;
    const conf = JSON.parse(readFileSync(path, "utf8")) as any;
    const token = conf?.gateway?.auth?.token;
    return typeof token === "string" && token.length > 0 ? token : undefined;
  } catch {
    return undefined;
  }
}

/**
 * One-shot, READ-ONLY WebSocket JSON-RPC against the OpenClaw gateway.
 * Connects as a loopback backend client with `operator.read` scope, runs the
 * given read-only RPC methods in sequence, then closes. It calls no mutating
 * RPC and sends no messages.
 */
export async function openclawReadRpc(
  wsUrl: string,
  methods: string[],
  timeoutMs = 6000,
): Promise<OpenClawRpcResult> {
  // Fail closed: reject any requested method that is not on the read-only
  // allowlist, before opening a socket.
  const disallowed = methods.filter((m) => !READ_ONLY_RPC.has(m));
  if (disallowed.length > 0) {
    return {
      connected: false,
      results: {},
      error: `disallowed non-read-only RPC method(s): ${disallowed.join(", ")}`,
    };
  }

  const token = readGatewayToken();
  return new Promise<OpenClawRpcResult>((resolve) => {
    const results: Record<string, unknown> = {};
    let serverVersion: string | undefined;
    let settled = false;
    let handshakeOk = false;
    let reqSeq = 0;
    const pending = new Map<string, string>();

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      resolve({ connected: false, results, error: (err as Error).message });
      return;
    }

    const finish = (error?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close();
      } catch {
        /* ignore */
      }
      resolve({ connected: handshakeOk, serverVersion, results, error });
    };
    const timer = setTimeout(() => finish("timeout"), timeoutMs);

    const send = (obj: unknown) => ws.send(JSON.stringify(obj));
    const callMethod = (index: number) => {
      if (index >= methods.length) {
        finish();
        return;
      }
      const id = `r${(reqSeq += 1)}`;
      pending.set(id, methods[index]);
      send({ type: "req", id, method: methods[index], params: {} });
    };

    ws.onopen = () => {
      const id = `r${(reqSeq += 1)}`;
      pending.set(id, "connect");
      send({
        type: "req",
        id,
        method: "connect",
        params: {
          minProtocol: 3,
          maxProtocol: 5,
          client: { id: "gateway-client", version: "0.1.0", platform: "macos", mode: "backend" },
          role: "operator",
          scopes: ["operator.read"],
          caps: [],
          commands: [],
          permissions: {},
          auth: token ? { token } : {},
          locale: "en-US",
          userAgent: "ai-os-mcp/0.1.0",
        },
      });
    };
    ws.onerror = () => {
      /* a close event follows */
    };
    ws.onclose = () => finish(handshakeOk ? undefined : "connection closed");
    ws.onmessage = (ev: MessageEvent) => {
      let msg: any;
      try {
        msg = JSON.parse(typeof ev.data === "string" ? ev.data : "");
      } catch {
        return;
      }
      if (msg?.type !== "res") return;
      const method = pending.get(msg.id);
      if (!method) return;
      pending.delete(msg.id);
      if (method === "connect") {
        if (!msg.ok) {
          finish("handshake failed");
          return;
        }
        handshakeOk = true;
        serverVersion = msg.payload?.server?.version;
        callMethod(0);
        return;
      }
      results[method] = msg.ok ? msg.payload : { error: "rpc failed" };
      callMethod(methods.indexOf(method) + 1);
    };
  });
}

/* eslint-enable @typescript-eslint/no-explicit-any */
