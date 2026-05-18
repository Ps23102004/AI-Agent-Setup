/**
 * PulseObserverSource — the single read-only seam for the Observer's data.
 *
 * Phase 2: `loadObserverPayload()` loads the fixture; `loadObserverPayloadLive()`
 * additionally merges real read-only liveness (Slice 2) onto the Hub nodes.
 * The event log stays the curated fixture — collectors produce infrastructure
 * signals, not task events (see 10-phase-2-collectors.md §1).
 *
 * Read-only: reads two fixture files plus one-shot liveness probes, and never
 * writes anything. The payload is a "live overlay" and is explicitly
 * NON-AUTHORITATIVE — the fixture on disk is the source of truth, and a
 * liveness failure falls back to it.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { mergeLiveness } from "@/lib/pulse/derive";
import type { HubState, InfraSignal, ObserverSource, PulseEvent } from "@/lib/pulse/schema";
import { parseEventLog, type InvalidEvent } from "@/lib/pulse/validate";

import { collectLiveness } from "./liveness";
import { collectSignals } from "./signals";

export interface ObserverPayload {
  hub: HubState;
  events: PulseEvent[];
  invalid: InvalidEvent[];
  /** Infrastructure signals — tool/host facts, kept separate from `events`. */
  signals: InfraSignal[];
  /** Where the payload came from — fixture, or fixture + live liveness. */
  source: ObserverSource;
  /** When this payload was assembled (not an audit timestamp). */
  generatedAt: string;
}

function fixturesDir(): string {
  return join(process.cwd(), "lib", "pulse", "fixtures");
}

/**
 * Load the Observer payload from the fixture. Pure read — reads
 * `hub-state.json` and `events.jsonl`, validates the event log, and returns
 * the result. No collectors are started; no file is written.
 */
export function loadObserverPayload(): ObserverPayload {
  const dir = fixturesDir();
  const hub = JSON.parse(readFileSync(join(dir, "hub-state.json"), "utf8")) as HubState;
  const { events, invalid } = parseEventLog(readFileSync(join(dir, "events.jsonl"), "utf8"));
  return {
    hub,
    events,
    invalid,
    signals: [],
    source: "fixture",
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Load the Observer payload with real read-only data merged in (Phase 2):
 * Slice 2 — liveness on the Hub agent/tool nodes; Slice 3 — infrastructure
 * signals. The event log is unchanged — it stays the curated fixture. Liveness
 * and signals are collected independently and each fails closed: a failure in
 * one leaves the fixture value (Hub) or an empty list (signals).
 */
export async function loadObserverPayloadLive(): Promise<ObserverPayload> {
  const base = loadObserverPayload();
  const [liveness, signals] = await Promise.all([
    collectLiveness().catch(() => null),
    collectSignals().catch(() => [] as InfraSignal[]),
  ]);
  return {
    ...base,
    hub: liveness ? mergeLiveness(base.hub, liveness) : base.hub,
    signals,
    source: liveness ? "live-liveness" : "fixture",
  };
}
