import { existsSync, readFileSync } from "node:fs";

import { loadConfig } from "@/lib/config";
import type { StreamLevel } from "@/lib/types";

import { getEventBus, type PublishInput } from "./event-bus";
import { fromAppDir } from "./paths";
import type { OpenClawChannel, OpenClawConnState, OpenClawSnapshot } from "./types";

const PULSEOS_VERSION = "0.3.0";

/** Minimum time between two notifications of the same transition kind — prevents a flapping gateway from flooding the event stream. */
const NOTIFY_MIN_INTERVAL_MS = 60_000;

type NotifyKind = "connected" | "disconnected" | "not-responding";

interface OpenClawConfig {
  wsUrl: string;
  configFile: string;
  refreshIntervalMs: number;
  reconnectMinMs: number;
  reconnectMaxMs: number;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fallback;
}

function loadOpenClawConfig(): OpenClawConfig {
  const cfg = loadConfig().orchestration?.openclaw ?? {};
  return {
    wsUrl: typeof cfg.wsUrl === "string" ? cfg.wsUrl : "ws://127.0.0.1:18789",
    configFile: fromAppDir(
      typeof cfg.configFile === "string" ? cfg.configFile : "~/.openclaw/openclaw.json",
    ),
    refreshIntervalMs: num(cfg.refreshIntervalMs, 12000),
    reconnectMinMs: num(cfg.reconnectMinMs, 2000),
    reconnectMaxMs: num(cfg.reconnectMaxMs, 30000),
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- gateway JSON-RPC payloads are dynamic */

// TODO(dedupe): near-identical to tools/dashboard/pulse-core/lib/server/openclaw.ts —
// consider extracting a shared adapter package if a third consumer ever needs one.

/**
 * Persistent read-only client for the OpenClaw gateway WebSocket JSON-RPC
 * control plane. Connects once as a trusted loopback backend client
 * (`operator.read` scope only), keeps the socket open with reconnect/backoff,
 * polls read-only RPCs for the snapshot, and forwards real gateway events to
 * the orchestration bus. The shared token is read at runtime and never logged
 * or exposed to the browser.
 */
export class OpenClawClient {
  private readonly cfg: OpenClawConfig;
  private ws?: WebSocket;
  private snapshot: OpenClawSnapshot;
  private started = false;
  private reqSeq = 0;
  private readonly pending = new Map<string, Pending>();
  private connState: OpenClawConnState = "disconnected";
  private connDetail = "not yet connected";
  private serverVersion?: string;
  private lastEventAt?: number;
  private reconnectDelay: number;
  private reconnectTimer?: ReturnType<typeof setTimeout>;
  private refreshTimer?: ReturnType<typeof setInterval>;
  private readonly lastNotifyAt: Partial<Record<NotifyKind, number>> = {};

  constructor(cfg: OpenClawConfig) {
    this.cfg = cfg;
    this.reconnectDelay = cfg.reconnectMinMs;
    this.snapshot = {
      connection: { state: "disconnected", wsUrl: cfg.wsUrl, detail: "not yet connected" },
      channels: [],
      agents: { total: 0 },
      sessions: { total: 0 },
      skills: { total: 0, eligible: 0, disabled: 0 },
      checkedAt: 0,
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.connect();
  }

  getSnapshot(): OpenClawSnapshot {
    return this.snapshot;
  }

  private setConn(state: OpenClawConnState, detail: string): void {
    this.connState = state;
    this.connDetail = detail;
    this.snapshot = {
      ...this.snapshot,
      connection: { state, wsUrl: this.cfg.wsUrl, serverVersion: this.serverVersion, detail },
      lastEventAt: this.lastEventAt,
      checkedAt: Date.now(),
    };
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
      if (!existsSync(this.cfg.configFile)) return undefined;
      const conf = JSON.parse(readFileSync(this.cfg.configFile, "utf8")) as any;
      const token = conf?.gateway?.auth?.token;
      return typeof token === "string" && token.length > 0 ? token : undefined;
    } catch {
      return undefined;
    }
  }

  private connect(): void {
    if (this.ws) return;
    this.setConn("connecting", `connecting to ${this.cfg.wsUrl}`);

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.cfg.wsUrl);
    } catch (err) {
      this.setConn("disconnected", `WebSocket init failed — ${(err as Error).message}`);
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => this.sendHandshake(this.readToken());
    ws.onmessage = (ev: MessageEvent) =>
      this.handleMessage(typeof ev.data === "string" ? ev.data : "");
    ws.onerror = () => {
      /* a close event always follows — reconnect is handled there */
    };
    ws.onclose = (ev: CloseEvent) => this.handleClose(ev?.code, ev?.reason);
  }

  private sendHandshake(token?: string): void {
    const params = {
      minProtocol: 3,
      maxProtocol: 5,
      client: {
        id: "gateway-client",
        version: PULSEOS_VERSION,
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
      userAgent: `pulseos/${PULSEOS_VERSION}`,
    };
    this.rpc("connect", params, 15000)
      .then((payload) => this.onHelloOk(payload))
      .catch((err: Error) => {
        this.setConn("disconnected", `handshake failed — ${err.message}`);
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
    this.reconnectDelay = this.cfg.reconnectMinMs;
    this.setConn(
      "connected",
      `connected to gateway${this.serverVersion ? ` v${this.serverVersion}` : ""}`,
    );
    this.notifyTransition("connected", {
      source: "openclaw",
      level: "ok",
      kind: "gateway",
      message: "gateway control plane connected",
    });
    void this.refreshSnapshot();
    this.refreshTimer = setInterval(() => void this.refreshSnapshot(), this.cfg.refreshIntervalMs);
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
    if (msg?.type === "event") {
      this.handleEvent(String(msg.event ?? ""), msg.payload);
    }
  }

  private errorText(error: unknown): string {
    const e = error as any;
    if (e && typeof e.message === "string") return e.message;
    if (e && typeof e.code === "string") return e.code;
    return "gateway error";
  }

  private handleEvent(event: string, payload: unknown): void {
    this.lastEventAt = Date.now();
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
    if (event === "health" || event === "presence" || event === "sessions.changed") {
      void this.refreshSnapshot();
    }
    const message = this.describeEvent(event, payload);
    if (message) {
      const level: StreamLevel = event.startsWith("exec.approval") ? "warn" : "info";
      getEventBus().publish({
        source: "openclaw",
        level,
        kind: event.split(".")[0] ?? "event",
        message,
      });
    }
  }

  /** Curated, non-noisy mapping of gateway events to bus messages. */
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

    this.snapshot = {
      connection: {
        state: "connected",
        wsUrl: this.cfg.wsUrl,
        serverVersion: this.serverVersion,
        detail: this.connDetail,
      },
      channels: chR.status === "fulfilled" ? this.parseChannels(chR.value) : this.snapshot.channels,
      agents: agR.status === "fulfilled" ? this.parseAgents(agR.value) : this.snapshot.agents,
      sessions: seR.status === "fulfilled" ? this.parseSessions(seR.value) : this.snapshot.sessions,
      skills: skR.status === "fulfilled" ? this.parseSkills(skR.value) : this.snapshot.skills,
      lastEventAt: this.lastEventAt,
      checkedAt: Date.now(),
    };
  }

  private parseChannels(value: unknown): OpenClawChannel[] {
    const v = value as any;
    const channelsObj = (v?.channels ?? {}) as Record<string, any>;
    const order: string[] = Array.isArray(v?.channelOrder)
      ? v.channelOrder
      : Object.keys(channelsObj);
    const labels = (v?.channelLabels ?? {}) as Record<string, unknown>;
    return order.map((id) => {
      const c = channelsObj[id] ?? {};
      return {
        id,
        label: typeof labels[id] === "string" ? (labels[id] as string) : undefined,
        configured: Boolean(c.configured),
        running: Boolean(c.running),
        lastError: typeof c.lastError === "string" ? c.lastError : undefined,
      };
    });
  }

  private parseAgents(value: unknown): OpenClawSnapshot["agents"] {
    const v = value as any;
    const list = Array.isArray(v?.agents) ? v.agents : [];
    return {
      total: list.length,
      defaultId: typeof v?.defaultId === "string" ? v.defaultId : undefined,
    };
  }

  private parseSessions(value: unknown): OpenClawSnapshot["sessions"] {
    const v = value as any;
    if (typeof v?.count === "number") return { total: v.count };
    return { total: Array.isArray(v?.sessions) ? v.sessions.length : 0 };
  }

  private parseSkills(value: unknown): OpenClawSnapshot["skills"] {
    const v = value as any;
    const list = Array.isArray(v?.skills) ? v.skills : [];
    let eligible = 0;
    let disabled = 0;
    for (const s of list) {
      if (s?.eligible) eligible += 1;
      if (s?.disabled) disabled += 1;
    }
    return { total: list.length, eligible, disabled };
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
    this.setConn(
      "disconnected",
      `disconnected${code ? ` (code ${code})` : ""}${reason ? ` — ${reason}` : ""}`,
    );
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
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.cfg.reconnectMaxMs);
  }
}

/* eslint-enable @typescript-eslint/no-explicit-any */

const KEY = Symbol.for("pulseos.openclawClient");

export function getOpenClawClient(): OpenClawClient {
  const g = globalThis as unknown as Record<symbol, OpenClawClient | undefined>;
  if (!g[KEY]) {
    g[KEY] = new OpenClawClient(loadOpenClawConfig());
    (g[KEY] as OpenClawClient).start();
  }
  return g[KEY] as OpenClawClient;
}
