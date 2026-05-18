/**
 * PulseOS — Phase 20: Octogent integration (the pure half).
 *
 * Octogent is the real, separately-running orchestration surface — a web-first
 * command surface for multiple coding agents. PulseOS *observes* it: it reads
 * Octogent's already-running local HTTP API and renders the state. It never
 * starts Octogent, spawns a PTY, writes a terminal, or opens a command socket.
 *
 * This module is pure — the shapes and the parser. The real read-only `fetch`
 * is in `lib/server/octogent.ts`.
 *
 * `OctogentState.dataSource` is the honesty marker:
 *   - `real`        — the API answered; the terminals are Octogent's own state.
 *   - `unreachable` — the API did not answer; PulseOS shows that plainly and
 *                     fabricates NOTHING. There is no fixture fallback for
 *                     Octogent — a missing Octogent is shown as missing.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "connect only to an already-running local Octogent API; no auto-start, no
 * PTY spawn, no terminal write, no WebSocket command path").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

/** The Octogent web UI URL (Vite dev server). Env-overridable. */
export const OCTOGENT_WEB_URL = "http://localhost:5173";
/** The Octogent local HTTP API URL. Env-overridable. */
export const OCTOGENT_API_URL = "http://127.0.0.1:8787";
/** The read-only API route PulseOS reads — the terminal snapshot list. */
export const OCTOGENT_SNAPSHOTS_ROUTE = "/api/terminal-snapshots";

/** Whether the Octogent state is from the live API or the API was unreachable. */
export type OctogentDataSource = "real" | "unreachable";

/**
 * One Octogent terminal — the subset of `GET /api/terminal-snapshots` PulseOS
 * displays. Every field is observed; PulseOS writes none of them.
 */
export interface OctogentTerminal {
  terminalId: string;
  label: string;
  /** Octogent's lifecycle state — `running` / `stale` / `stopped` / `exited` / `registered`. */
  lifecycleState: string;
  /** The tentacle this terminal belongs to. */
  tentacleId: string;
  tentacleName: string;
  workspaceMode: string;
}

/**
 * Octogent's observed state. `dataSource` is `real` only when the API answered;
 * an unreachable Octogent is reported as `unreachable` with empty terminals —
 * never faked.
 */
export interface OctogentState {
  dataSource: OctogentDataSource;
  webUrl: string;
  apiUrl: string;
  reachable: boolean;
  terminals: OctogentTerminal[];
  /** Count of distinct tentacle ids across the terminals. */
  tentacleCount: number;
  /** Count of terminals whose lifecycle state is `running`. */
  runningCount: number;
  /** An honest one-line note — what was observed, or why it is unreachable. */
  note: string;
}

/** The state PulseOS shows when Octogent's API does not answer — nothing faked. */
export function unreachableOctogent(note: string): OctogentState {
  return {
    dataSource: "unreachable",
    webUrl: OCTOGENT_WEB_URL,
    apiUrl: OCTOGENT_API_URL,
    reachable: false,
    terminals: [],
    tentacleCount: 0,
    runningCount: 0,
    note,
  };
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function str(v: unknown, fallback: string): string {
  return typeof v === "string" && v.length > 0 ? v : fallback;
}

/**
 * Parse the raw `GET /api/terminal-snapshots` body into an `OctogentState`.
 * Lenient and defensive — a non-array body, or entries missing fields, yield a
 * best-effort `real` state (the API DID answer). Pure.
 */
export function parseTerminalSnapshots(raw: unknown): OctogentState {
  const terminals: OctogentTerminal[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!isPlainObject(entry)) continue;
      const terminalId = str(entry.terminalId, "");
      if (terminalId.length === 0) continue;
      terminals.push({
        terminalId,
        label: str(entry.label, terminalId),
        lifecycleState: str(entry.lifecycleState ?? entry.state, "unknown"),
        tentacleId: str(entry.tentacleId, "—"),
        tentacleName: str(entry.tentacleName, "—"),
        workspaceMode: str(entry.workspaceMode, "—"),
      });
    }
  }
  const tentacleIds = new Set(terminals.map((t) => t.tentacleId));
  const runningCount = terminals.filter((t) => t.lifecycleState === "running").length;
  return {
    dataSource: "real",
    webUrl: OCTOGENT_WEB_URL,
    apiUrl: OCTOGENT_API_URL,
    reachable: true,
    terminals,
    tentacleCount: tentacleIds.size,
    runningCount,
    note:
      terminals.length === 0
        ? "Octogent API reachable — no terminals registered"
        : `Octogent API reachable — ${terminals.length} terminal(s), ${runningCount} running`,
  };
}

/** A one-line, human-readable summary of Octogent's state. Pure. */
export function summarizeOctogent(state: OctogentState): string {
  if (state.dataSource === "unreachable") {
    return `Octogent unreachable — ${state.note}`;
  }
  return (
    `Octogent live (${state.apiUrl}) — ${state.terminals.length} terminal(s), ` +
    `${state.runningCount} running, ${state.tentacleCount} tentacle(s)`
  );
}
