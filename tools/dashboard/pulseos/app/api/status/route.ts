import { existsSync, statSync } from "node:fs";
import os from "node:os";
import { join, resolve } from "node:path";

import { NextResponse } from "next/server";

import { AGENTS, type AgentDef } from "@/lib/agents";
import { checkCodexAuth, findOnPath } from "@/lib/cli";
import { loadConfig, type PulseConfig } from "@/lib/config";
import { probe } from "@/lib/health";
import {
  bootstrapCollectors,
  getGitNexusCollector,
  getOpenClawClient,
  getRufloAdapter,
} from "@/lib/server/collector";
import type { GitNexusSnapshot, OpenClawSnapshot, RufloSnapshot } from "@/lib/server/types";
import type { AgentCheck, AgentState, AgentStatus, StatusResponse } from "@/lib/types";

// Always evaluate fresh — this endpoint runs live health probes.
export const dynamic = "force-dynamic";

/** Setup hints shown when a CLI is not found on PATH. */
const CLI_HINTS: Record<string, string> = {
  claude: "Install Claude Code (see docs.claude.com) — the `claude` CLI was not found on PATH.",
  codex: "Install the Codex CLI, then run `codex login` to create ~/.codex/auth.json.",
  gitnexus: "Install GitNexus, e.g. `npm i -g gitnexus`, then run `gitnexus analyze`.",
  ollama: "Install Ollama from ollama.com (or `brew install ollama`).",
  openclaw: "Install the OpenClaw CLI (`npm i -g openclaw`).",
};

const HTTP_HINTS: Record<string, string> = {
  "local-llm": "Start Ollama: run `ollama serve` or launch the Ollama app.",
};

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

function isDir(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function hostLabel(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

interface DeriveInput {
  cliFound: boolean;
  cliPath: string | null;
  httpOk: boolean;
  fsPrimaryOk: boolean;
  /** Whether this provider's API-key env var is set (presence only). */
  apiKeyPresent: boolean;
  /** Codex only — presence/mtime of ~/.codex/auth.json (contents never read). */
  codexAuth?: { exists: boolean; mtimeMs: number | null };
}

function relativeTime(mtimeMs: number): string {
  const deltaMs = Date.now() - mtimeMs;
  const days = Math.floor(deltaMs / 86_400_000);
  if (days >= 1) return `${days}d ago`;
  const hours = Math.floor(deltaMs / 3_600_000);
  if (hours >= 1) return `${hours}h ago`;
  const minutes = Math.max(0, Math.floor(deltaMs / 60_000));
  return `${minutes}m ago`;
}

/** Roll the individual checks up into one state + summary line per agent. */
function deriveState(def: AgentDef, x: DeriveInput): { state: AgentState; detail: string } {
  switch (def.id) {
    case "claude":
      return x.cliFound
        ? {
            state: "online",
            detail: `CLI available${x.cliPath ? ` · ${x.cliPath}` : ""} · provider API not wired (placeholder).`,
          }
        : { state: "stub", detail: "CLI not detected on PATH · provider API not wired." };

    case "codex": {
      if (!x.cliFound) {
        return { state: "offline", detail: "Codex CLI not detected on PATH." };
      }
      if (!x.codexAuth?.exists) {
        return {
          state: "degraded",
          detail: "Codex CLI installed but not authenticated — run `codex login` (~/.codex/auth.json missing).",
        };
      }
      const since = x.codexAuth.mtimeMs !== null ? relativeTime(x.codexAuth.mtimeMs) : "unknown time";
      return {
        state: "online",
        detail: `CLI available · authenticated (auth.json last updated ${since}). Provider API not wired — a live call may still fail on quota/billing (see docs/ai-os/pulseos/41-phase-25-web-provider-call.md).`,
      };
    }

    case "openai":
    case "gemini":
    case "grok":
    case "glm":
      return x.apiKeyPresent
        ? {
            state: "online",
            detail: `Configured — ${def.apiKeyEnv} is set in the environment. Env-driven; no live model API call is wired yet.`,
          }
        : {
            state: "stub",
            detail: `Web provider — ${def.apiKeyEnv ?? "API key"} not set. Add it to .env.local or ~/.zshrc (see .env.example) to mark configured.`,
          };

    case "local-llm":
      if (x.httpOk) return { state: "online", detail: "Ollama API responding — local models ready." };
      if (x.cliFound)
        return { state: "degraded", detail: "Ollama CLI installed but API not responding — run `ollama serve`." };
      return { state: "offline", detail: "Ollama not detected and API not responding." };

    case "obsidian":
      return x.fsPrimaryOk
        ? { state: "online", detail: "Vault reachable — memory layer available." }
        : { state: "offline", detail: "Vault path not reachable — set obsidian.vaultPath." };

    // gitnexus / openclaw / ruflo states are computed by the orchestration overlay below.
    default:
      return { state: "stub", detail: "Awaiting orchestration snapshot." };
  }
}

async function buildAgent(def: AgentDef, config: PulseConfig): Promise<AgentStatus> {
  const checks: AgentCheck[] = [];
  const services = config.services ?? {};

  // --- CLI availability (read-only PATH lookup, the binary is never run) ---
  let cliFound = false;
  let cliPath: string | null = null;
  if (def.cli) {
    const r = findOnPath(def.cli);
    cliFound = r.found;
    cliPath = r.path;
    checks.push({
      label: `${def.cli} CLI`,
      ok: r.found,
      detail: r.found ? (r.path ?? "found on PATH") : "not found on PATH",
      hint: r.found ? undefined : CLI_HINTS[def.cli],
    });
  }

  // --- Codex auth-file presence (read-only fs check; contents never read) ---
  let codexAuth: { exists: boolean; mtimeMs: number | null } | undefined;
  if (def.id === "codex") {
    codexAuth = checkCodexAuth();
    checks.push({
      label: "auth.json",
      ok: codexAuth.exists,
      detail: codexAuth.exists
        ? `present · last updated ${relativeTime(codexAuth.mtimeMs ?? Date.now())}`
        : "not found · run `codex login`",
      hint: codexAuth.exists ? undefined : CLI_HINTS.codex,
    });
  }

  // --- API-key presence (server-side; the value is NEVER read or exposed) ---
  let apiKeyPresent = false;
  if (def.apiKeyEnv) {
    const raw = process.env[def.apiKeyEnv];
    apiKeyPresent = typeof raw === "string" && raw.trim().length > 0;
    checks.push({
      label: "API key",
      ok: apiKeyPresent,
      detail: apiKeyPresent
        ? `configured · ${def.apiKeyEnv} is set`
        : `not set · define ${def.apiKeyEnv}`,
      hint: apiKeyPresent
        ? undefined
        : `Set ${def.apiKeyEnv} in .env.local or ~/.zshrc — see .env.example and docs/ai-os/pulseos/29-provider-credentials.md`,
    });
  }

  // --- HTTP health probe (Ollama only — GitNexus/OpenClaw use the collectors) ---
  let httpOk = false;
  if (def.httpProbe) {
    const svc = services[def.httpProbe] ?? {};
    const healthUrl = str(svc.healthCheck);
    if (healthUrl) {
      const r = await probe(healthUrl);
      httpOk = r.ok;
      checks.push({
        label: `HTTP ${hostLabel(healthUrl)}`,
        ok: r.ok,
        detail: r.ok
          ? `HTTP ${r.status} · ${r.latencyMs} ms`
          : `no response${r.error ? ` — ${r.error}` : ""}`,
        hint: r.ok ? undefined : HTTP_HINTS[def.id],
      });
    }
  }

  // --- filesystem checks ---
  let fsPrimaryOk = false;
  if (def.fsCheck === "obsidian-vault") {
    const vaultPath = str(config.obsidian?.vaultPath);
    if (!vaultPath || vaultPath.startsWith("REPLACE_ME")) {
      checks.push({
        label: "Vault path",
        ok: false,
        detail: "not configured",
        hint: "Set obsidian.vaultPath in pulseos.config.json.",
      });
    } else {
      fsPrimaryOk = isDir(vaultPath);
      checks.push({
        label: "Vault path",
        ok: fsPrimaryOk,
        detail: fsPrimaryOk ? vaultPath : `not found: ${vaultPath}`,
      });
    }
  }

  if (def.fsCheck === "ruflo-folder") {
    const rel = str(services.ruflo?.path) ?? "../../orchestration/ruflo";
    const rufloPath = resolve(process.cwd(), rel);
    const folderOk = isDir(rufloPath);
    fsPrimaryOk = folderOk;
    checks.push({
      label: "Folder",
      ok: folderOk,
      detail: folderOk ? rufloPath : `not found: ${rufloPath}`,
      hint: folderOk ? undefined : "Expected the vendored RuFlo at tools/orchestration/ruflo.",
    });
    const pkgOk = folderOk && existsSync(join(rufloPath, "package.json"));
    checks.push({ label: "package.json", ok: pkgOk, detail: pkgOk ? "present" : "missing" });
    const nmOk = folderOk && isDir(join(rufloPath, "node_modules"));
    checks.push({
      label: "node_modules",
      ok: nmOk,
      detail: nmOk ? "installed" : "not installed",
      hint: folderOk && !nmOk ? "Run `npm install` in tools/orchestration/ruflo." : undefined,
    });
  }

  const { state, detail } = deriveState(def, {
    cliFound,
    cliPath,
    httpOk,
    fsPrimaryOk,
    apiKeyPresent,
    codexAuth,
  });
  return {
    id: def.id,
    label: def.label,
    role: def.role,
    kind: def.kind,
    state,
    detail,
    checks: checks.length > 0 ? checks : undefined,
  };
}

/* ----------------------- orchestration overlays ----------------------- */

function gitnexusOverlay(base: AgentStatus, snap: GitNexusSnapshot): AgentStatus {
  const checks: AgentCheck[] = [...(base.checks ?? [])];
  const cliOk = checks.some((c) => c.label.includes("CLI") && c.ok);
  const serve = snap.serve;
  const idx = snap.index;

  checks.push({
    label: "graph server",
    ok: serve.state === "healthy",
    optional: serve.state === "down",
    detail: serve.detail,
    hint:
      serve.state === "hung"
        ? "Graph server hung — kill the `gitnexus serve` process and restart it."
        : serve.state === "down"
          ? "Optional — start `gitnexus serve` for the :4747 graph API (CLI/MCP work without it)."
          : undefined,
  });
  checks.push({
    label: "repo index",
    ok: idx.present && idx.fresh !== false,
    optional: idx.present && idx.fresh === false,
    detail: idx.detail,
    hint:
      !idx.present
        ? "Run `npx gitnexus analyze` to build the index."
        : idx.fresh === false
          ? "Index is stale — run `npx gitnexus analyze` to refresh it."
          : undefined,
  });

  let state: AgentState;
  let detail: string;
  if (!cliOk) {
    state = "offline";
    detail = "GitNexus CLI not detected on PATH.";
  } else if (serve.state === "hung") {
    state = "degraded";
    detail = "GitNexus CLI ok · graph server hung — restart `gitnexus serve`.";
  } else if (serve.state === "healthy") {
    state = "online";
    detail = `Graph server healthy · ${idx.detail}`;
  } else {
    state = "online";
    detail = `CLI / MCP mode · ${idx.detail}`;
  }
  return { ...base, state, detail, checks, url: serve.url };
}

function openclawOverlay(base: AgentStatus, snap: OpenClawSnapshot): AgentStatus {
  const checks: AgentCheck[] = [...(base.checks ?? [])];
  const conn = snap.connection;

  checks.push({
    label: "WS gateway",
    ok: conn.state === "connected",
    detail: conn.detail,
    hint:
      conn.state === "disconnected"
        ? "Gateway control plane unreachable — check `openclaw-local status`."
        : undefined,
  });
  if (conn.state === "connected") {
    const running = snap.channels.filter((c) => c.running).length;
    const channelText =
      snap.channels.length > 0
        ? snap.channels.map((c) => `${c.id}${c.running ? "" : " (stopped)"}`).join(", ")
        : "none";
    checks.push({
      label: "channels",
      ok: true,
      optional: true,
      detail: `${snap.channels.length} configured · ${running} running — ${channelText}`,
    });
    checks.push({
      label: "sessions",
      ok: true,
      optional: true,
      detail: `${snap.sessions.total} active · ${snap.agents.total} agents · ${snap.skills.total} skills`,
    });
  }

  let state: AgentState;
  let detail: string;
  if (conn.state === "connected") {
    state = "online";
    detail = `Gateway connected · ${snap.channels.length} channels · ${snap.sessions.total} sessions`;
  } else if (conn.state === "connecting") {
    state = "degraded";
    detail = "Connecting to the gateway control plane…";
  } else {
    state = "offline";
    detail = `Gateway control plane unreachable — ${conn.detail}`;
  }
  return { ...base, state, detail, checks, url: "http://localhost:18789" };
}

function rufloOverlay(base: AgentStatus, snap: RufloSnapshot): AgentStatus {
  const checks: AgentCheck[] = [...(base.checks ?? [])];
  const folderOk = checks.some((c) => c.label === "Folder" && c.ok);

  checks.push({
    label: "daemon",
    ok: snap.daemon.running,
    optional: !snap.daemon.running,
    detail: snap.daemon.detail,
  });
  if (snap.initialized) {
    checks.push({
      label: "agents",
      ok: true,
      optional: true,
      detail: `${snap.agents.active} active / ${snap.agents.total} total`,
    });
    const taskSummary =
      Object.entries(snap.tasks.byStatus)
        .map(([k, v]) => `${v} ${k}`)
        .join(" · ") || "none";
    checks.push({
      label: "tasks",
      ok: true,
      optional: true,
      detail: `${snap.tasks.total} total — ${taskSummary}`,
    });
  } else {
    checks.push({
      label: "runtime telemetry",
      ok: false,
      optional: true,
      detail: "not initialized — no .claude-flow / .swarm activity files",
      hint: "Run `ruflo init` in tools/orchestration/ruflo/ to enable activity monitoring.",
    });
  }

  let state: AgentState;
  if (!folderOk) state = "offline";
  else if (snap.initialized && snap.daemon.running) state = "online";
  else state = "stub";
  return { ...base, state, detail: snap.detail, checks };
}

/* ---------------------------------------------------------------------- */

export async function GET() {
  bootstrapCollectors();
  const config = loadConfig();

  const agents = await Promise.all(
    AGENTS.map(async (def): Promise<AgentStatus> => {
      const base = await buildAgent(def, config);
      switch (def.id) {
        case "gitnexus":
          return gitnexusOverlay(base, getGitNexusCollector().getSnapshot());
        case "openclaw":
          return openclawOverlay(base, getOpenClawClient().getSnapshot());
        case "ruflo":
          return rufloOverlay(base, getRufloAdapter().getSnapshot());
        default:
          return base;
      }
    }),
  );

  const host = {
    platform: process.platform,
    hostname: os.hostname(),
    uptimeSec: Math.round(os.uptime()),
    loadavg: os.loadavg(),
    cpuCount: os.cpus().length,
    memTotal: os.totalmem(),
    memFree: os.freemem(),
    nodeVersion: process.version,
  };

  const payload: StatusResponse = { ts: Date.now(), agents, host };
  return NextResponse.json(payload);
}
