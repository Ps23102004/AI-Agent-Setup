import { existsSync, statSync } from "node:fs";
import os from "node:os";
import { join, resolve } from "node:path";

import { NextResponse } from "next/server";

import { AGENTS, type AgentDef } from "@/lib/agents";
import { findOnPath } from "@/lib/cli";
import { loadConfig, type PulseConfig } from "@/lib/config";
import { probe } from "@/lib/health";
import type { AgentCheck, AgentState, AgentStatus, StatusResponse } from "@/lib/types";

// Always evaluate fresh — this endpoint runs live health probes.
export const dynamic = "force-dynamic";

/** Setup hints shown when a CLI is not found on PATH. */
const CLI_HINTS: Record<string, string> = {
  claude: "Install Claude Code (see docs.claude.com) — the `claude` CLI was not found on PATH.",
  codex: "Install the Codex CLI and authenticate (~/.codex/auth.json).",
  gitnexus: "Install GitNexus, e.g. `npm i -g gitnexus`, then run `gitnexus analyze`.",
  ollama: "Install Ollama from ollama.com (or `brew install ollama`).",
  openclaw: "Install the OpenClaw CLI (`npm i -g openclaw`).",
};

/** Command hints shown when an expected HTTP endpoint does not respond. */
const HTTP_HINTS: Record<string, string> = {
  "local-llm": "Start Ollama: run `ollama serve` or launch the Ollama app.",
  gitnexus:
    "No graph server on :4747 — this is normal for CLI/MCP use. Run `gitnexus analyze` in a repo, or start a graph server on :4747 if you have one.",
  openclaw: "Start the gateway: `openclaw-local restart` (launchd label ai.openclaw.gateway).",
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
}

/** Roll the individual checks up into one state + summary line per agent. */
function deriveState(def: AgentDef, x: DeriveInput): { state: AgentState; detail: string } {
  switch (def.id) {
    case "claude":
    case "codex":
      return x.cliFound
        ? {
            state: "online",
            detail: `CLI available${x.cliPath ? ` · ${x.cliPath}` : ""} · provider API not wired (placeholder).`,
          }
        : { state: "stub", detail: "CLI not detected on PATH · provider API not wired." };

    case "gemini":
    case "grok":
      return { state: "stub", detail: "Provider placeholder — no CLI and no live API call wired." };

    case "local-llm":
      if (x.httpOk) return { state: "online", detail: "Ollama API responding — local models ready." };
      if (x.cliFound)
        return { state: "degraded", detail: "Ollama CLI installed but API not responding — run `ollama serve`." };
      return { state: "offline", detail: "Ollama not detected and API not responding." };

    case "gitnexus":
      if (!x.cliFound) return { state: "offline", detail: "GitNexus CLI not detected on PATH." };
      return x.httpOk
        ? { state: "online", detail: "GitNexus CLI available · graph server responding on :4747." }
        : { state: "online", detail: "GitNexus CLI available · graph server (:4747) not running — CLI/MCP mode." };

    case "obsidian":
      return x.fsPrimaryOk
        ? { state: "online", detail: "Vault reachable — memory layer available." }
        : { state: "offline", detail: "Vault path not reachable — set obsidian.vaultPath." };

    case "openclaw":
      if (x.httpOk) return { state: "online", detail: "OpenClaw gateway responding on :18789." };
      if (x.cliFound)
        return {
          state: "degraded",
          detail: "OpenClaw CLI installed but gateway not responding — `openclaw-local restart`.",
        };
      return { state: "offline", detail: "OpenClaw gateway not responding and CLI not detected." };

    case "ruflo":
      return x.fsPrimaryOk
        ? { state: "stub", detail: "RuFlo installed (CLI swarm) — no HTTP endpoint to probe live." }
        : { state: "offline", detail: "RuFlo folder not found at the configured path." };

    default:
      return { state: "stub", detail: "No checks configured." };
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

  // --- HTTP health probe ---
  let httpOk = false;
  let displayUrl: string | undefined;
  if (def.httpProbe) {
    const svc = services[def.httpProbe] ?? {};
    const healthUrl = str(svc.healthCheck);
    displayUrl =
      str(svc.controlUi) ?? str(svc.baseUrl) ?? str(svc.gatewayUrl) ?? str(svc.url) ?? healthUrl;
    if (healthUrl) {
      const p = await probe(healthUrl);
      httpOk = p.ok;
      checks.push({
        label: `HTTP ${hostLabel(healthUrl)}`,
        ok: p.ok,
        // GitNexus has no HTTP server by default — treat its probe as optional.
        optional: def.id === "gitnexus",
        detail: p.ok
          ? `HTTP ${p.status} · ${p.latencyMs} ms`
          : `no response${p.error ? ` — ${p.error}` : ""}`,
        hint: p.ok ? undefined : HTTP_HINTS[def.id],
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

  const { state, detail } = deriveState(def, { cliFound, cliPath, httpOk, fsPrimaryOk });

  return {
    id: def.id,
    label: def.label,
    role: def.role,
    kind: def.kind,
    state,
    detail,
    url: displayUrl,
    checks: checks.length > 0 ? checks : undefined,
  };
}

export async function GET() {
  const config = loadConfig();
  const agents = await Promise.all(AGENTS.map((def) => buildAgent(def, config)));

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
