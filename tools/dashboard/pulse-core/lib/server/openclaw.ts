import { existsSync, readFileSync } from "node:fs";

import { adapterConfig } from "@/lib/config";
import type { NodeCheck, NodeState, NodeStatus } from "@/lib/types";

import { getEventBus, type PublishInput } from "./event-bus";
import { expandHome } from "./paths";

const PULSECORE_VERSION = "0.1.0";

/** Minimum time between two notifications of the same transition kind — prevents a flapping gateway from flooding the event stream. */
const NOTIFY_MIN_INTERVAL_MS = 60_000;

type NotifyKind = "connected" | "disconnected" | "not-responding";

type ConnState = "connected" | "connecting" | "disconnected";

interface Pending {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/* eslint-disable @typescript-eslint/no-explicit-any -- gateway JSON-RPC payloads are dynamic */

// TODO(dedupe): near-identical to tools/dashboard/pulseos/lib/server/openclaw.ts —
// consider extracting a shared adapter package if a third consumer ever needs one.

/**
 * Read-only OpenClaw adapter. Maintains a persistent WebSocket JSON-RPC
 * connection to the gateway as a loopback backend client with `operator.read`
 * scope only — it never calls a mutating RPC. The shared token is read at
 * runtime from the gateway config and is never logged or exposed.
 */
export class OpenClawAdapter {
  private readonly wsUrl: string;
  private readonly configFile: string;
  private readonly refreshIntervalMs: number;
  private readonly reconnectMinMs: number;
  private readonly reconnectMaxMs: number;

  private ws?: WebSocket;
  private started = false;
  private reqSeq = 0;
  private readonly pending = new Map<string, Pending>();
  private connState: ConnState = "disconnected";
  private connDetail = "not yet connected";
  private serverVersion?: string;
  private reconnectDelay: number;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private refreshTimer?: ReturnType<typeof setInterval>;
  private readonly lastNotifyAt: Partial<Record<NotifyKind, number>> = {};

  private channels: { id: string; running: boolean }[] = [];
  private agentCount = 0;
  private sessionCount = 0;
  private skillCount = 0;

  constructor() {
    const cfg = adapterConfig("openclaw");
    this.wsUrl = typeof cfg.wsUrl === "string" ? cfg.wsUrl : "ws://127.0.0.1:18789";
    this.configFile = expandHome(
      typeof cfg.configFile === "string" ? cfg.configFile : "~/.openclaw/openclaw.json",
    );
    this.refreshIntervalMs = typeof cfg.refreshIntervalMs === "number" ? cfg.refreshIntervalMs : 12000;
    this.reconnectMinMs = typeof cfg.reconnectMinMs === "number" ? cfg.reconnectMinMs : 2000;
    this.reconnectMaxMs = typeof cfg.reconnectMaxMs === "number" ? cfg.reconnectMaxMs : 30000;
    this.reconnectDelay = this.reconnectMinMs;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.connect();
  }

  getStatus(): NodeStatus {
    const checks: NodeCheck[] = [];
    let state: NodeState;
    let detail: string;
    if (this.connState === "connected") {
      state = "online";
      detail = `Gateway connected · ${this.channels.length} channels · ${this.sessionCount} sessions`;
      checks.push({ label: "WS gateway", ok: true, detail: this.connDetail });
      const running = this.channels.filter((c) => c.running).length;
      checks.push({
        label: "channels",
        ok: true,
        detail: `${this.channels.length} configured · ${running} running`,
      });
      checks.push({
        label: "sessions",
        ok: true,
        detail: `${this.sessionCount} active · ${this.agentCount} agents · ${this.skillCount} skills`,
      });
    } else if (this.connState === "connecting") {
      state = "degraded";
      detail = "Connecting to the gateway control plane…";
      checks.push({ label: "WS gateway", ok: false, detail: this.connDetail });
    } else {
      state = "offline";
      detail = `Gateway control plane unreachable — ${this.connDetail}`;
      checks.push({ label: "WS gateway", ok: false, detail: this.connDetail });
    }
    return { state, detail, checks, links: [{ label: "Hermes Control UI", url: "http://localhost:18789" }] };
  }

  /** Publish a state-transition event, but only once per NOTIFY_MIN_INTERVAL_MS per kind — a flapping gateway otherwise floods the event stream. */
  private notifyTransition(kind: NotifyKind, event: PublishInput): void {
    const now = Date.now();
    const last = this.lastNotifyAt[kind];
    this.lastNotifyAt[kind] = now;
    if (last !== undefined && now - last < NOTIFY_MIN_INTERVAL_MS) return;
    getEventBus().publish(event);
  }

  private readToken(): string | undefined {
    try {
      if (!existsSync(this.configFile)) return undefined;
      const conf = JSON.parse(readFileSync(this.configFile, "utf8")) as any;
      const token = conf?.gateway?.auth?.token;
      return typeof token === "string" && token.length > 0 ? token : undefined;
    } catch {
      return undefined;
    }
  }

  private connect(): void {
    if (this.ws) return;
    this.connState = "connecting";
    this.connDetail = `connecting to ${this.wsUrl}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.wsUrl);
    } catch (err) {
      this.connState = "disconnected";
      this.connDetail = `WebSocket init failed — ${(err as Error).message}`;
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => this.sendHandshake(this.readToken());
    ws.onmessage = (ev: MessageEvent) =>
      this.handleMessage(typeof ev.data === "string" ? ev.data : "");
    ws.onerror = () => {
      /* a close event always follows — reconnect handled there */
    };
    ws.onclose = (ev: CloseEvent) => this.handleClose(ev?.code, ev?.reason);
  }

  private sendHandshake(token?: string): void {
    const params = {
      minProtocol: 3,
      maxProtocol: 5,
      client: {
        id: "gateway-client",
        version: PULSECORE_VERSION,
        platform: process.platform === "darwin" ? "macos" : process.platform,
        mode: "backend",
      },
      role: "operator",
      scopes: ["operator.read"],
      caps: [],
      commands: [],
      permissions: {},
      auth: token ? { token } : {},
      locale: "en-US",
      userAgent: `pulsecore/${PULSECORE_VERSION}`,
    };
    this.rpc("connect", params, 15000)
      .then((payload) => this.onHelloOk(payload))
      .catch((err: Error) => {
        this.connState = "disconnected";
        this.connDetail = `handshake failed — ${err.message}`;
        try {
          this.ws?.close();
        } catch {
          /* ignore */
        }
      });
  }

  private onHelloOk(payload: unknown): void {
    const p = payload as any;
    const version = p?.server?.version;
    if (typeof version === "string") this.serverVersion = version;
    this.reconnectDelay = this.reconnectMinMs;
    this.connState = "connected";
    this.connDetail = `connected to gateway${this.serverVersion ? ` v${this.serverVersion}` : ""}`;
    this.notifyTransition("connected", {
      source: "openclaw",
      level: "ok",
      kind: "gateway",
      message: "gateway control plane connected",
    });
    void this.refreshSnapshot();
    this.refreshTimer = setInterval(() => void this.refreshSnapshot(), this.refreshIntervalMs);
  }

  private rpc(method: string, params: unknown, timeoutMs = 30000): Promise<unknown> {
    const ws = this.ws;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error("socket not open"));
    }
    this.reqSeq += 1;
    const id = `req-${Date.now()}-${this.reqSeq}`;
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`RPC ${method} timed out`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try {
        ws.send(JSON.stringify({ type: "req", id, method, params }));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err as Error);
      }
    });
  }

  private handleMessage(raw: string): void {
    if (!raw) return;
    let msg: any;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg?.type === "res") {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.ok) p.resolve(msg.payload);
      else p.reject(new Error(this.errorText(msg.error)));
      return;
    }
    if (msg?.type === "event") this.handleEvent(String(msg.event ?? ""), msg.payload);
  }

  private errorText(error: unknown): string {
    const e = error as any;
    if (e && typeof e.message === "string") return e.message;
    if (e && typeof e.code === "string") return e.code;
    return "gateway error";
  }

  private handleEvent(event: string, payload: unknown): void {
    if (event === "connect.challenge" || event === "heartbeat" || event === "tick") return;
    if (event === "shutdown") {
      getEventBus().publish({
        source: "openclaw",
        level: "warn",
        kind: "gateway",
        message: "gateway shutting down",
      });
      return;
    }
    if (
      event === "health" ||
      event === "presence" ||
      event === "sessions.changed" ||
      event === "channels"
    ) {
      void this.refreshSnapshot();
    }
    const message = this.describeEvent(event, payload);
    if (message) {
      getEventBus().publish({
        source: "openclaw",
        level: event.startsWith("exec.approval") ? "warn" : "info",
        kind: event.split(".")[0] ?? "event",
        message,
      });
    }
  }

  private describeEvent(event: string, payload: unknown): string | null {
    const p = payload as any;
    switch (event) {
      case "sessions.changed":
        return "session index changed";
      case "cron":
        return `cron ${p?.jobId ?? p?.id ?? "job"} ${p?.status ?? "updated"}`;
      case "channels":
        return "channel status changed";
      case "node.pair.requested":
        return "node pairing requested";
      case "node.pair.resolved":
        return "node pairing resolved";
      case "exec.approval.requested":
        return "exec approval requested";
      case "exec.approval.resolved":
        return "exec approval resolved";
      default:
        return null;
    }
  }

  private async refreshSnapshot(): Promise<void> {
    if (this.connState !== "connected" || !this.ws) return;
    const [chR, agR, seR, skR] = await Promise.allSettled([
      this.rpc("channels.status", {}),
      this.rpc("agents.list", {}),
      this.rpc("sessions.list", {}),
      this.rpc("skills.status", {}),
    ]);
    if ([chR, agR, seR, skR].every((r) => r.status === "rejected")) {
      this.notifyTransition("not-responding", {
        source: "openclaw",
        level: "warn",
        kind: "gateway",
        message: "gateway not responding — reconnecting",
      });
      try {
        this.ws.close();
      } catch {
        /* ignore */
      }
      return;
    }
    if (chR.status === "fulfilled") this.channels = this.parseChannels(chR.value);
    if (agR.status === "fulfilled") this.agentCount = this.parseAgents(agR.value);
    if (seR.status === "fulfilled") this.sessionCount = this.parseSessions(seR.value);
    if (skR.status === "fulfilled") this.skillCount = this.parseSkills(skR.value);
  }

  private parseChannels(value: unknown): { id: string; running: boolean }[] {
    const v = value as any;
    const obj = (v?.channels ?? {}) as Record<string, any>;
    const order: string[] = Array.isArray(v?.channelOrder) ? v.channelOrder : Object.keys(obj);
    return order.map((id) => ({ id, running: Boolean(obj[id]?.running) }));
  }
  private parseAgents(value: unknown): number {
    const v = value as any;
    return Array.isArray(v?.agents) ? v.agents.length : 0;
  }
  private parseSessions(value: unknown): number {
    const v = value as any;
    if (typeof v?.count === "number") return v.count;
    return Array.isArray(v?.sessions) ? v.sessions.length : 0;
  }
  private parseSkills(value: unknown): number {
    const v = value as any;
    return Array.isArray(v?.skills) ? v.skills.length : 0;
  }

  private handleClose(code?: number, reason?: string): void {
    this.ws = undefined;
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = undefined;
    }
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error("socket closed"));
      this.pending.delete(id);
    }
    const wasConnected = this.connState === "connected";
    this.connState = "disconnected";
    this.connDetail = `disconnected${code ? ` (code ${code})` : ""}${reason ? ` — ${reason}` : ""}`;
    if (wasConnected) {
      this.notifyTransition("disconnected", {
        source: "openclaw",
        level: "warn",
        kind: "gateway",
        message: "gateway connection lost",
      });
    }
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    const delay = this.reconnectDelay;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      this.connect();
    }, delay);
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.reconnectMaxMs);
  }
}

/* eslint-enable @typescript-eslint/no-explicit-any */
