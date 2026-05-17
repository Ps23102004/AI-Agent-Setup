import {
  closeSync,
  existsSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  statSync,
  watch,
  type FSWatcher,
} from "node:fs";
import { dirname, join } from "node:path";

import { loadConfig } from "@/lib/config";
import type { StreamLevel } from "@/lib/types";

import { getEventBus } from "./event-bus";
import { fromAppDir } from "./paths";
import type { RufloSnapshot } from "./types";

interface RufloConfig {
  claudeFlowDir: string;
  swarmDir: string;
  pollIntervalMs: number;
}

function loadRufloConfig(): RufloConfig {
  const cfg = loadConfig().orchestration?.ruflo ?? {};
  return {
    claudeFlowDir: fromAppDir(
      typeof cfg.claudeFlowDir === "string"
        ? cfg.claudeFlowDir
        : "../../orchestration/ruflo/.claude-flow",
    ),
    swarmDir: fromAppDir(
      typeof cfg.swarmDir === "string" ? cfg.swarmDir : "../../orchestration/ruflo/.swarm",
    ),
    pollIntervalMs:
      typeof cfg.pollIntervalMs === "number" && cfg.pollIntervalMs > 0 ? cfg.pollIntervalMs : 8000,
  };
}

/**
 * Safe read-only adapter for RuFlo. RuFlo exposes no runtime API or event bus,
 * so this watches/polls its on-disk telemetry: `.claude-flow/` (daemon state +
 * daemon.log) and `.swarm/` (agent + task records). When RuFlo has not been
 * initialized the adapter reports that honestly — it never invents activity.
 */
export class RufloAdapter {
  private readonly cfg: RufloConfig;
  private snapshot: RufloSnapshot;
  private timer?: ReturnType<typeof setInterval>;
  private debounce?: ReturnType<typeof setTimeout>;
  private readonly watchers = new Map<string, FSWatcher>();
  private started = false;
  private logOffset = 0;
  private logPrimed = false;
  private lastDaemonRunning?: boolean;
  private lastTaskTotal?: number;

  constructor(cfg: RufloConfig) {
    this.cfg = cfg;
    this.snapshot = {
      initialized: false,
      claudeFlowDir: cfg.claudeFlowDir,
      swarmDir: cfg.swarmDir,
      daemon: { running: false, detail: "not yet checked" },
      agents: { total: 0, active: 0 },
      tasks: { total: 0, byStatus: {} },
      detail: "not yet checked",
      checkedAt: 0,
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.refresh();
    this.timer = setInterval(() => this.refresh(), this.cfg.pollIntervalMs);
    this.attachWatchers();
  }

  getSnapshot(): RufloSnapshot {
    return this.snapshot;
  }

  private attachWatchers(): void {
    // Watch the RuFlo root so the data dirs are picked up when they appear.
    this.watchDir(dirname(this.cfg.claudeFlowDir));
    this.watchDir(this.cfg.claudeFlowDir);
    this.watchDir(join(this.cfg.swarmDir, "tasks"));
    this.watchDir(join(this.cfg.swarmDir, "agents"));
  }

  private watchDir(dir: string): void {
    if (this.watchers.has(dir) || !existsSync(dir)) return;
    try {
      const w = watch(dir, () => {
        this.tailLog();
        if (this.debounce) clearTimeout(this.debounce);
        this.debounce = setTimeout(() => {
          this.attachWatchers();
          this.refresh();
        }, 700);
      });
      this.watchers.set(dir, w);
    } catch {
      // fs.watch unavailable for this dir — poll loop still covers it
    }
  }

  private refresh(): void {
    const cfInit = existsSync(this.cfg.claudeFlowDir);
    const swInit = existsSync(this.cfg.swarmDir);
    const initialized = cfInit || swInit;

    const daemon = cfInit ? this.readDaemon() : { running: false, detail: "RuFlo not initialized" };
    const agents = this.readAgents();
    const tasks = this.readTasks();

    if (this.lastDaemonRunning !== undefined && daemon.running !== this.lastDaemonRunning) {
      getEventBus().publish({
        source: "ruflo",
        level: daemon.running ? "ok" : "warn",
        kind: "daemon",
        message: `worker daemon ${daemon.running ? "started" : "stopped"}`,
      });
    }
    this.lastDaemonRunning = daemon.running;

    if (this.lastTaskTotal !== undefined && tasks.total !== this.lastTaskTotal) {
      getEventBus().publish({
        source: "ruflo",
        level: "info",
        kind: "task",
        message: `task ledger changed — ${tasks.total} task(s)`,
      });
    }
    this.lastTaskTotal = tasks.total;

    const detail = !initialized
      ? "RuFlo not initialized — run `ruflo init` in tools/orchestration/ruflo/"
      : daemon.running
        ? `daemon running · ${agents.active}/${agents.total} agents active · ${tasks.total} tasks`
        : `initialized · daemon stopped · ${tasks.total} tasks`;

    this.snapshot = {
      initialized,
      claudeFlowDir: this.cfg.claudeFlowDir,
      swarmDir: this.cfg.swarmDir,
      daemon,
      agents,
      tasks,
      detail,
      checkedAt: Date.now(),
    };

    this.tailLog();
    this.attachWatchers();
  }

  private readDaemon(): RufloSnapshot["daemon"] {
    const pidFile = join(this.cfg.claudeFlowDir, "daemon.pid");
    if (!existsSync(pidFile)) return { running: false, detail: "daemon not started" };
    try {
      const pid = Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10);
      if (!Number.isFinite(pid)) return { running: false, detail: "invalid daemon.pid" };
      try {
        process.kill(pid, 0); // signal 0 = liveness probe only; does not signal the process
        return { running: true, pid, detail: `daemon running (pid ${pid})` };
      } catch {
        return { running: false, pid, detail: `stale daemon.pid — pid ${pid} not alive` };
      }
    } catch {
      return { running: false, detail: "could not read daemon.pid" };
    }
  }

  private readAgents(): RufloSnapshot["agents"] {
    const dir = join(this.cfg.swarmDir, "agents");
    if (!existsSync(dir)) return { total: 0, active: 0 };
    let total = 0;
    let active = 0;
    try {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith(".json")) continue;
        total += 1;
        try {
          const rec = JSON.parse(readFileSync(join(dir, file), "utf8")) as { status?: unknown };
          const status = String(rec.status ?? "").toLowerCase();
          if (status === "active" || status === "running" || status === "busy") active += 1;
        } catch {
          // unreadable agent record — skip
        }
      }
    } catch {
      // dir unreadable
    }
    return { total, active };
  }

  private readTasks(): RufloSnapshot["tasks"] {
    const dir = join(this.cfg.swarmDir, "tasks");
    const byStatus: Record<string, number> = {};
    let total = 0;
    if (!existsSync(dir)) return { total, byStatus };
    try {
      for (const file of readdirSync(dir)) {
        if (!file.endsWith(".json")) continue;
        total += 1;
        try {
          const rec = JSON.parse(readFileSync(join(dir, file), "utf8")) as { status?: unknown };
          const status = String(rec.status ?? "unknown").toLowerCase();
          byStatus[status] = (byStatus[status] ?? 0) + 1;
        } catch {
          byStatus.unknown = (byStatus.unknown ?? 0) + 1;
        }
      }
    } catch {
      // dir unreadable
    }
    return { total, byStatus };
  }

  /** Stream new lines appended to .claude-flow/daemon.log onto the event bus. */
  private tailLog(): void {
    const logPath = join(this.cfg.claudeFlowDir, "daemon.log");
    if (!existsSync(logPath)) return;
    try {
      const size = statSync(logPath).size;
      if (size < this.logOffset) this.logOffset = 0; // rotated/truncated
      if (!this.logPrimed) {
        // Prime to end-of-file on first sighting so only NEW lines stream.
        this.logOffset = size;
        this.logPrimed = true;
        return;
      }
      if (size <= this.logOffset) return;
      const fd = openSync(logPath, "r");
      try {
        const len = size - this.logOffset;
        const buf = Buffer.alloc(len);
        readSync(fd, buf, 0, len, this.logOffset);
        this.logOffset = size;
        for (const line of buf.toString("utf8").split("\n")) {
          const trimmed = line.trim();
          if (trimmed) this.publishLogLine(trimmed);
        }
      } finally {
        closeSync(fd);
      }
    } catch {
      // log unreadable — ignore
    }
  }

  private publishLogLine(line: string): void {
    // Expected format: [ISO timestamp] [LEVEL] message
    const match = line.match(/^\[[^\]]*\]\s*\[(\w+)\]\s*(.*)$/);
    const rawLevel = (match?.[1] ?? "info").toLowerCase();
    const message = match?.[2] ?? line;
    const level: StreamLevel =
      rawLevel === "error" || rawLevel === "fatal"
        ? "error"
        : rawLevel === "warn" || rawLevel === "warning"
          ? "warn"
          : rawLevel === "success" || rawLevel === "ok"
            ? "ok"
            : "info";
    getEventBus().publish({
      source: "ruflo",
      level,
      kind: "daemon-log",
      message: message.slice(0, 300),
    });
  }
}

const KEY = Symbol.for("pulseos.rufloAdapter");

export function getRufloAdapter(): RufloAdapter {
  const g = globalThis as unknown as Record<symbol, RufloAdapter | undefined>;
  if (!g[KEY]) {
    g[KEY] = new RufloAdapter(loadRufloConfig());
    (g[KEY] as RufloAdapter).start();
  }
  return g[KEY] as RufloAdapter;
}
