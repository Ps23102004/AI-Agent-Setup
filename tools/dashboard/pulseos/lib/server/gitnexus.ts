import { existsSync, readFileSync, watch, type FSWatcher } from "node:fs";
import { join } from "node:path";

import { loadConfig } from "@/lib/config";

import { getEventBus } from "./event-bus";
import { repoRoot } from "./paths";
import type { GitNexusSnapshot, ServeState } from "./types";

/** Resolve the repo's current HEAD commit by reading .git directly (no subprocess). */
function readHeadCommit(repoDir: string): string | undefined {
  try {
    const head = readFileSync(join(repoDir, ".git", "HEAD"), "utf8").trim();
    if (!head.startsWith("ref:")) return head || undefined; // detached HEAD = raw SHA
    const ref = head.slice(4).trim();
    const loosePath = join(repoDir, ".git", ref);
    if (existsSync(loosePath)) return readFileSync(loosePath, "utf8").trim() || undefined;
    // packed-refs fallback
    const packed = join(repoDir, ".git", "packed-refs");
    if (existsSync(packed)) {
      for (const line of readFileSync(packed, "utf8").split("\n")) {
        if (!line || line.startsWith("#") || line.startsWith("^")) continue;
        const sp = line.indexOf(" ");
        if (sp > 0 && line.slice(sp + 1).trim() === ref) return line.slice(0, sp);
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

interface GitNexusConfig {
  serveUrl: string;
  probeTimeoutMs: number;
  pollIntervalMs: number;
  repoDir: string;
  gitnexusDir: string;
  metaPath: string;
}

function num(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function loadGitNexusConfig(): GitNexusConfig {
  const cfg = loadConfig().orchestration?.gitnexus ?? {};
  const repoDir = repoRoot();
  const gitnexusDir = join(repoDir, ".gitnexus");
  return {
    serveUrl: typeof cfg.serveUrl === "string" ? cfg.serveUrl : "http://localhost:4747",
    probeTimeoutMs: num(cfg.probeTimeoutMs, 2500),
    pollIntervalMs: num(cfg.pollIntervalMs, 15000),
    repoDir,
    gitnexusDir,
    metaPath: join(gitnexusDir, "meta.json"),
  };
}

/**
 * Collects real GitNexus state: the `gitnexus serve` HTTP server health
 * (healthy / hung / down) and the on-disk repo analysis index freshness.
 * All access is read-only — HTTP GETs plus `.gitnexus/meta.json` reads.
 */
export class GitNexusCollector {
  private readonly cfg: GitNexusConfig;
  private snapshot: GitNexusSnapshot;
  private timer?: ReturnType<typeof setInterval>;
  private watcher?: FSWatcher;
  private debounce?: ReturnType<typeof setTimeout>;
  private started = false;
  private lastServeState: ServeState = "unknown";
  private lastIndexedAt?: string;

  constructor(cfg: GitNexusConfig) {
    this.cfg = cfg;
    this.snapshot = {
      serve: { state: "unknown", url: cfg.serveUrl, detail: "not yet probed" },
      index: { present: false, detail: "not yet read" },
      checkedAt: 0,
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    void this.refresh();
    this.timer = setInterval(() => void this.refresh(), this.cfg.pollIntervalMs);
    this.attachWatcher();
  }

  getSnapshot(): GitNexusSnapshot {
    return this.snapshot;
  }

  private attachWatcher(): void {
    if (this.watcher || !existsSync(this.cfg.gitnexusDir)) return;
    try {
      this.watcher = watch(this.cfg.gitnexusDir, () => {
        if (this.debounce) clearTimeout(this.debounce);
        this.debounce = setTimeout(() => void this.refresh(), 1000);
      });
    } catch {
      // fs.watch unavailable — the poll loop still refreshes
    }
  }

  private async refresh(): Promise<void> {
    const serve = await this.probeServe();
    const index = this.readIndex();

    if (this.lastServeState !== "unknown" && serve.state !== this.lastServeState) {
      getEventBus().publish({
        source: "gitnexus",
        level: serve.state === "healthy" ? "ok" : "warn",
        kind: "serve",
        message: `graph server ${serve.state} (${serve.url})`,
      });
    }
    this.lastServeState = serve.state;

    if (index.present && index.indexedAt && index.indexedAt !== this.lastIndexedAt) {
      if (this.lastIndexedAt !== undefined) {
        getEventBus().publish({
          source: "gitnexus",
          level: "ok",
          kind: "index",
          message: `repo re-analyzed — ${index.stats?.nodes ?? 0} symbols`,
        });
      }
      this.lastIndexedAt = index.indexedAt;
    }

    this.snapshot = { serve, index, checkedAt: Date.now() };
    this.attachWatcher();
  }

  private async probeServe(): Promise<GitNexusSnapshot["serve"]> {
    const url = this.cfg.serveUrl;
    const start = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.probeTimeoutMs);
    try {
      const res = await fetch(`${url}/api/health`, { signal: controller.signal, cache: "no-store" });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return { state: "down", url, latencyMs, detail: `unexpected HTTP ${res.status} from /api/health` };
      }
      let version: string | undefined;
      try {
        const info = await fetch(`${url}/api/info`, {
          cache: "no-store",
          signal: AbortSignal.timeout(this.cfg.probeTimeoutMs),
        });
        if (info.ok) {
          const body = (await info.json()) as { version?: unknown };
          if (typeof body.version === "string") version = body.version;
        }
      } catch {
        // /api/info is best-effort
      }
      return {
        state: "healthy",
        url,
        version,
        latencyMs,
        detail: `graph server healthy${version ? ` · v${version}` : ""} · ${latencyMs} ms`,
      };
    } catch (err) {
      const latencyMs = Date.now() - start;
      const name = (err as Error).name;
      // AbortError/TimeoutError = the process is listening but not answering (hung).
      // Anything else (connection refused) = no server (normal CLI/MCP mode).
      if (name === "AbortError" || name === "TimeoutError") {
        return {
          state: "hung",
          url,
          latencyMs,
          detail: `graph server not responding within ${this.cfg.probeTimeoutMs} ms — possibly hung`,
        };
      }
      return { state: "down", url, latencyMs, detail: "graph server not running (CLI / MCP mode)" };
    } finally {
      clearTimeout(timer);
    }
  }

  private readIndex(): GitNexusSnapshot["index"] {
    if (!existsSync(this.cfg.metaPath)) {
      return { present: false, detail: "no .gitnexus index — run `gitnexus analyze`" };
    }
    try {
      const meta = JSON.parse(readFileSync(this.cfg.metaPath, "utf8")) as {
        indexedAt?: string;
        lastCommit?: string;
        stats?: Record<string, number>;
      };
      const currentCommit = readHeadCommit(this.cfg.repoDir);
      const indexedCommit = typeof meta.lastCommit === "string" ? meta.lastCommit : undefined;
      const fresh =
        currentCommit && indexedCommit ? currentCommit === indexedCommit : undefined;
      const s = meta.stats ?? {};
      const stats = {
        files: num(s.files, 0),
        nodes: num(s.nodes, 0),
        edges: num(s.edges, 0),
        processes: num(s.processes, 0),
        communities: num(s.communities, 0),
      };
      const freshLabel =
        fresh === undefined ? "freshness unknown" : fresh ? "up-to-date" : "STALE — re-analyze";
      return {
        present: true,
        indexedAt: meta.indexedAt,
        indexedCommit,
        currentCommit,
        fresh,
        stats,
        detail: `${stats.nodes} symbols · ${stats.edges} relations · ${freshLabel}`,
      };
    } catch (err) {
      return { present: false, detail: `could not read meta.json — ${(err as Error).message}` };
    }
  }
}

const KEY = Symbol.for("pulseos.gitnexusCollector");

export function getGitNexusCollector(): GitNexusCollector {
  const g = globalThis as unknown as Record<symbol, GitNexusCollector | undefined>;
  if (!g[KEY]) {
    g[KEY] = new GitNexusCollector(loadGitNexusConfig());
    (g[KEY] as GitNexusCollector).start();
  }
  return g[KEY] as GitNexusCollector;
}
