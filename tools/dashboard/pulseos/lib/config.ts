import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { PipelineStage } from "./types";

/** Loose typing for pulseos.config.json — fields are optional and forward-compatible. */
export interface PulseConfig {
  version?: string;
  name?: string;
  description?: string;
  helix?: {
    workflowMode?: string;
    availableModes?: string[];
    activeWorkspace?: string | null;
    note?: string;
  };
  dashboard?: {
    port?: number;
    pollIntervalMs?: number;
    realtime?: Record<string, unknown>;
  };
  ports?: Record<string, number>;
  services?: Record<string, Record<string, unknown>>;
  obsidian?: Record<string, unknown>;
  providers?: Record<string, Record<string, unknown>>;
  /** Wiring for the real orchestration collectors (GitNexus / RuFlo / OpenClaw). */
  orchestration?: {
    gitnexus?: Record<string, unknown>;
    ruflo?: Record<string, unknown>;
    openclaw?: Record<string, unknown>;
  };
  workflow?: { pipeline?: PipelineStage[]; note?: string };
}

/**
 * Read pulseos.config.json from the project root.
 * Never throws — a missing/broken config degrades to an empty object so the
 * dashboard still renders (with placeholders) instead of crashing.
 */
export function loadConfig(): PulseConfig {
  try {
    const file = join(process.cwd(), "pulseos.config.json");
    return JSON.parse(readFileSync(file, "utf8")) as PulseConfig;
  } catch (err) {
    console.warn("[pulseos] could not load pulseos.config.json:", (err as Error).message);
    return {};
  }
}
