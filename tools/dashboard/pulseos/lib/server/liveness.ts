/**
 * PulseOS Phase 2, Slice 2 — real read-only liveness.
 *
 * One-shot, read-only liveness checks for the Observer's tool/agent nodes.
 * Deliberately NOT the persistent dashboard collectors: no poll loops, no
 * fs.watch, no WebSocket, no subprocess — just a PATH lookup, one HTTP probe,
 * and a directory check, evaluated per call. This keeps Slice 2 free of the
 * "collectors started from multiple routes / unbounded watchers" risks the
 * Codex review flagged.
 *
 * Liveness is node STATE, not a task event — it never becomes a PulseEvent.
 * Never throws; a node that cannot be verified is reported `unknown` or simply
 * omitted, never faked. See docs/ai-os/pulseos/10-phase-2-collectors.md §2.
 */

import { statSync } from "node:fs";

import { findOnPath } from "@/lib/cli";
import { loadConfig } from "@/lib/config";
import { probe } from "@/lib/health";
import type { LivenessInfo } from "@/lib/pulse/schema";

function isDir(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

/** CLI-on-PATH nodes: a read-only PATH lookup — the binary is never executed. */
const CLI_NODES: readonly (readonly [string, string])[] = [
  ["codex", "codex"],
  ["claude", "claude"],
  ["gitnexus", "gitnexus"],
];

/**
 * Collect real liveness for the nodes that have an honest read-only signal:
 * codex / claude / gitnexus (CLI on PATH), local-llm (Ollama HTTP probe),
 * memory (Obsidian vault directory), dashboard (this app is running).
 *
 * Nodes with no honest one-shot check — research, phone, validation — are
 * intentionally omitted; the caller keeps their fixture values.
 */
export async function collectLiveness(): Promise<Record<string, LivenessInfo>> {
  const out: Record<string, LivenessInfo> = {};

  for (const [id, bin] of CLI_NODES) {
    try {
      const r = findOnPath(bin);
      out[id] = r.found
        ? { liveness: "online", note: `live · ${bin} CLI on PATH` }
        : { liveness: "offline", note: `live · ${bin} CLI not found on PATH` };
    } catch {
      out[id] = { liveness: "unknown", note: `live · ${bin} check failed` };
    }
  }

  // Local LLM — one time-boxed HTTP probe of the Ollama API.
  try {
    const cfg = loadConfig();
    const url =
      (typeof cfg.services?.ollama?.healthCheck === "string"
        ? (cfg.services.ollama.healthCheck as string)
        : undefined) ?? "http://localhost:11434/api/tags";
    const r = await probe(url);
    out["local-llm"] = r.ok
      ? { liveness: "online", note: "live · Ollama API responding" }
      : { liveness: "offline", note: "live · Ollama API not responding" };
  } catch {
    out["local-llm"] = { liveness: "unknown", note: "live · Ollama check failed" };
  }

  // Memory — the Obsidian vault directory is reachable.
  try {
    const vault = loadConfig().obsidian?.vaultPath;
    const path = typeof vault === "string" ? vault : "";
    const ok = path.length > 0 && !path.startsWith("REPLACE_ME") && isDir(path);
    out["memory"] = ok
      ? { liveness: "online", note: "live · Obsidian vault reachable" }
      : { liveness: "offline", note: "live · Obsidian vault path not reachable" };
  } catch {
    out["memory"] = { liveness: "unknown", note: "live · vault check failed" };
  }

  // Dashboard — if this code is executing, PulseOS itself is up.
  out["dashboard"] = { liveness: "online", note: "live · PulseOS app running" };

  return out;
}
