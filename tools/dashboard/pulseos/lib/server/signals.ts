/**
 * PulseOS Phase 2, Slice 3 — infrastructure signals.
 *
 * One-shot, read-only probes of the surrounding tooling — GitNexus index
 * freshness, the RuFlo daemon, the OpenClaw gateway, and the Codex / Claude /
 * Ollama CLIs/APIs. The result is a list of `InfraSignal`s — tool/host facts.
 *
 * These are NOT PulseEvents: they carry no task identity and never enter the
 * event feed. This module deliberately does NOT use the persistent dashboard
 * collectors: no event collectors, no fs.watch, no WebSocket, no daemon, no
 * subprocess. Every check is a single read-only file read, a PATH lookup, a
 * time-boxed HTTP probe, or a `process.kill(pid, 0)` liveness test (signal 0
 * sends nothing and starts nothing). Never throws.
 * See docs/ai-os/pulseos/10-phase-2-collectors.md §2.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { findOnPath } from "@/lib/cli";
import { loadConfig } from "@/lib/config";
import { probe } from "@/lib/health";
import type { InfraSignal } from "@/lib/pulse/schema";
import { interpretOctogentSignal } from "@/lib/pulse/tool-inventory";

import { fromAppDir, repoRoot } from "./paths";

function cfgString(v: unknown, fallback: string): string {
  return typeof v === "string" && v.length > 0 ? v : fallback;
}

/** Resolve the repo's current HEAD commit by reading .git directly — no subprocess. */
function readHeadCommit(repoDir: string): string | undefined {
  try {
    const head = readFileSync(join(repoDir, ".git", "HEAD"), "utf8").trim();
    if (!head.startsWith("ref:")) return head || undefined;
    const ref = head.slice(4).trim();
    const loose = join(repoDir, ".git", ref);
    if (existsSync(loose)) return readFileSync(loose, "utf8").trim() || undefined;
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

/** GitNexus index freshness — a one-shot read of `.gitnexus/meta.json`. */
function gitnexusIndexSignal(): InfraSignal {
  const id = "gitnexus-index";
  const label = "GitNexus index";
  const metaPath = join(repoRoot(), ".gitnexus", "meta.json");
  if (!existsSync(metaPath)) {
    return { id, label, status: "down", detail: "no .gitnexus index — run `gitnexus analyze`" };
  }
  try {
    const meta = JSON.parse(readFileSync(metaPath, "utf8")) as {
      lastCommit?: string;
      stats?: Record<string, number>;
    };
    const current = readHeadCommit(repoRoot());
    const indexed = typeof meta.lastCommit === "string" ? meta.lastCommit : undefined;
    const fresh = current && indexed ? current === indexed : undefined;
    const nodes = meta.stats?.nodes ?? 0;
    const freshLabel =
      fresh === undefined ? "freshness unknown" : fresh ? "up-to-date" : "STALE — re-analyze";
    return { id, label, status: fresh === false ? "warn" : "ok", detail: `${nodes} symbols · ${freshLabel}` };
  } catch {
    return { id, label, status: "unknown", detail: "meta.json unreadable" };
  }
}

/** RuFlo daemon — read `daemon.pid`, then a `kill(pid, 0)` liveness test only. */
function rufloDaemonSignal(): InfraSignal {
  const id = "ruflo-daemon";
  const label = "RuFlo daemon";
  try {
    const claudeFlowDir = fromAppDir(
      cfgString(loadConfig().orchestration?.ruflo?.claudeFlowDir, "../../orchestration/ruflo/.claude-flow"),
    );
    if (!existsSync(claudeFlowDir)) {
      return { id, label, status: "down", detail: "RuFlo not initialized" };
    }
    const pidFile = join(claudeFlowDir, "daemon.pid");
    if (!existsSync(pidFile)) {
      return { id, label, status: "warn", detail: "initialized · daemon not started" };
    }
    const pid = Number.parseInt(readFileSync(pidFile, "utf8").trim(), 10);
    if (!Number.isFinite(pid)) {
      return { id, label, status: "unknown", detail: "invalid daemon.pid" };
    }
    try {
      // signal 0 = liveness probe only: sends no signal, starts/stops nothing.
      process.kill(pid, 0);
      return { id, label, status: "ok", detail: `daemon running (pid ${pid})` };
    } catch {
      return { id, label, status: "warn", detail: `stale daemon.pid — pid ${pid} not alive` };
    }
  } catch {
    return { id, label, status: "unknown", detail: "RuFlo state unreadable" };
  }
}

/**
 * Octogent — a read-only check that the vendored control-surface directory is
 * present. No subprocess, no probe (config `healthCheck` is `null`), no
 * watcher. The result is shaped by the pure `interpretOctogentSignal`.
 */
function octogentSignal(): InfraSignal {
  try {
    const dir = fromAppDir(
      cfgString(loadConfig().services?.octogent?.path, "../../orchestration/octogent-dashboard"),
    );
    return interpretOctogentSignal(existsSync(dir));
  } catch {
    return {
      id: "octogent",
      label: "Octogent dashboard",
      status: "unknown",
      detail: "Octogent state unreadable",
    };
  }
}

/**
 * Collect all infrastructure signals. Two time-boxed HTTP probes run in
 * parallel; everything else is synchronous read-only checks.
 */
export async function collectSignals(): Promise<InfraSignal[]> {
  const cfg = loadConfig();

  const gatewayUrl = cfgString(cfg.services?.openclaw?.healthCheck, "http://localhost:18789");
  const ollamaUrl = cfgString(cfg.services?.ollama?.healthCheck, "http://localhost:11434/api/tags");

  const [gateway, ollama] = await Promise.all([probe(gatewayUrl), probe(ollamaUrl)]);

  const codex = findOnPath("codex");
  const claude = findOnPath("claude");

  return [
    gitnexusIndexSignal(),
    rufloDaemonSignal(),
    octogentSignal(),
    {
      id: "openclaw-gateway",
      label: "OpenClaw gateway",
      status: gateway.ok ? "ok" : "down",
      detail: gateway.ok
        ? `gateway reachable · HTTP ${gateway.status}`
        : `gateway unreachable${gateway.error ? ` — ${gateway.error}` : ""}`,
    },
    {
      id: "codex-cli",
      label: "Codex CLI",
      status: codex.found ? "ok" : "down",
      detail: codex.found ? `on PATH${codex.path ? ` · ${codex.path}` : ""}` : "not found on PATH",
    },
    {
      id: "claude-cli",
      label: "Claude CLI",
      status: claude.found ? "ok" : "down",
      detail: claude.found ? `on PATH${claude.path ? ` · ${claude.path}` : ""}` : "not found on PATH",
    },
    {
      id: "ollama",
      label: "Local LLM (Ollama)",
      status: ollama.ok ? "ok" : "down",
      detail: ollama.ok ? "Ollama API responding" : "Ollama API not responding",
    },
  ];
}
