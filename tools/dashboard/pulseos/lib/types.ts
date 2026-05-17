// Shared types for the PulseOS dashboard.

export type AgentState = "online" | "offline" | "degraded" | "stub" | "checking";
export type AgentKind = "provider" | "service" | "tool";

/** A single named check contributing to an agent's rolled-up state. */
export interface AgentCheck {
  label: string;
  ok: boolean;
  /** Short human detail — a resolved path, an HTTP code, etc. */
  detail: string;
  /** Command/setup hint shown when the check fails. */
  hint?: string;
  /** Optional checks render muted (not red) when they fail. */
  optional?: boolean;
}

export interface AgentStatus {
  id: string;
  label: string;
  role: string;
  kind: AgentKind;
  state: AgentState;
  /** One-line human explanation of the rolled-up state. */
  detail: string;
  /** Optional clickable URL for the agent's UI / API. */
  url?: string;
  /** Per-agent checks (CLI on PATH, HTTP probe, filesystem detection). */
  checks?: AgentCheck[];
}

export interface HostInfo {
  platform: string;
  hostname: string;
  uptimeSec: number;
  loadavg: number[];
  cpuCount: number;
  memTotal: number;
  memFree: number;
  nodeVersion: string;
}

/** Payload returned by GET /api/status (polling endpoint). */
export interface StatusResponse {
  ts: number;
  agents: AgentStatus[];
  host: HostInfo;
}

export type TaskLevel = "info" | "ok" | "warn" | "error";

/** Event shape emitted by the SSE task feed (/api/stream). */
export interface TaskEvent {
  type: "task" | "hello";
  id?: string;
  ts: number;
  /** "demo" for the sample feed; real sources will set their own tag. */
  source?: string;
  level?: TaskLevel;
  agent?: string;
  message?: string;
}

export interface PipelineStage {
  id: string;
  label: string;
  owner: string;
}

/** A markdown note discovered in the Obsidian vault (metadata only). */
export interface NoteEntry {
  name: string;
  /** Absolute path on disk. */
  path: string;
  /** Path relative to the vault root. */
  relPath: string;
  modifiedMs: number;
  sizeBytes: number;
  /** obsidian:// URI to open the note in the Obsidian app. */
  obsidianUri: string;
}

/** Payload returned by GET /api/notes. */
export interface NotesResult {
  available: boolean;
  vaultPath?: string;
  reason?: string;
  notes: NoteEntry[];
  /** How many markdown files were scanned. */
  scanned?: number;
}
