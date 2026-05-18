/**
 * PulseObserverSource — the single read-only seam for the Observer's data.
 *
 * Phase 2, Slice 1 (Codex-reviewed): this just loads the fixture. It exists so
 * the Observer's data flows through one named seam instead of an inline file
 * read — later slices merge real read-only liveness here without touching the
 * page or the API route.
 *
 * Read-only: it reads two fixture files and never writes anything. The payload
 * it returns is a "live overlay" and is explicitly NON-AUTHORITATIVE — the
 * fixture on disk is the source of truth. See docs/ai-os/pulseos/
 * 10-phase-2-collectors.md.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { HubState, PulseEvent } from "@/lib/pulse/schema";
import { parseEventLog, type InvalidEvent } from "@/lib/pulse/validate";

export interface ObserverPayload {
  hub: HubState;
  events: PulseEvent[];
  invalid: InvalidEvent[];
  /** Where the payload came from. "fixture" until live slices land. */
  source: "fixture";
  /** When this payload was assembled (not an audit timestamp). */
  generatedAt: string;
}

function fixturesDir(): string {
  return join(process.cwd(), "lib", "pulse", "fixtures");
}

/**
 * Load the Observer payload. Pure read — reads `hub-state.json` and
 * `events.jsonl`, validates the event log, and returns the result. No
 * collectors are started; no file is written.
 */
export function loadObserverPayload(): ObserverPayload {
  const dir = fixturesDir();
  const hub = JSON.parse(readFileSync(join(dir, "hub-state.json"), "utf8")) as HubState;
  const { events, invalid } = parseEventLog(readFileSync(join(dir, "events.jsonl"), "utf8"));
  return {
    hub,
    events,
    invalid,
    source: "fixture",
    generatedAt: new Date().toISOString(),
  };
}
