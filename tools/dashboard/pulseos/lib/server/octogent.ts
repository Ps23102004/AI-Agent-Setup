/**
 * PulseOS — Phase 20: the Octogent read-only collector (server-side).
 *
 * `collectOctogent` does ONE thing: a single read-only `GET` to the
 * already-running local Octogent HTTP API, with a short timeout, and parses
 * the terminal snapshot. It is the only seam that touches Octogent.
 *
 * Hard boundaries — by construction:
 *   - **Read-only.** A `GET` to `/api/terminal-snapshots`. No `POST`, no `PATCH`,
 *     no `DELETE`, no WebSocket, no terminal write, no command path.
 *   - **No auto-start.** It connects to an Octogent that is *already running*.
 *     It never spawns Octogent, never opens a PTY.
 *   - **Fail-closed.** Any failure — unreachable, timeout, bad status, bad body
 *     — yields an honest `unreachable` state. Octogent state is NEVER faked and
 *     has NO fixture fallback: missing Octogent is shown as missing.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md.
 */

import {
  OCTOGENT_API_URL,
  OCTOGENT_SNAPSHOTS_ROUTE,
  parseTerminalSnapshots,
  unreachableOctogent,
  type OctogentState,
} from "@/lib/pulse/octogent";

/** Wall-clock budget for the read-only probe (ms). */
const PROBE_TIMEOUT_MS = 2_500;

/**
 * Probe the local Octogent API once, read-only. Returns the parsed
 * `OctogentState` on success, or an honest `unreachable` state on any failure.
 * Never throws.
 */
export async function collectOctogent(): Promise<OctogentState> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(`${OCTOGENT_API_URL}${OCTOGENT_SNAPSHOTS_ROUTE}`, {
      method: "GET",
      signal: controller.signal,
      headers: { accept: "application/json" },
    });
    if (!res.ok) {
      return unreachableOctogent(`Octogent API returned HTTP ${res.status}`);
    }
    const body: unknown = await res.json();
    return parseTerminalSnapshots(body);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return unreachableOctogent(`Octogent API not answering — ${reason}`);
  } finally {
    clearTimeout(timer);
  }
}
