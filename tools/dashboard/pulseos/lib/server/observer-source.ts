/**
 * PulseObserverSource — the single read-only seam for the Observer's data.
 *
 * - `loadObserverPayload()` — the fixture Hub + the resolved event log.
 * - `loadObserverPayloadLive()` — additionally merges real read-only liveness
 *   (Phase 2 Slice 2) and infrastructure signals (Slice 3).
 *
 * Event log (Phase 3 Slice 2): the **local runtime log**
 * `.pulseos/events.jsonl` is used when it has at least one valid event; the
 * curated fixture is the fallback (no local log, empty, or no valid lines).
 * `eventSource` records which won.
 *
 * Read-only: this reads fixture files, the local event log, and one-shot
 * liveness probes — it never writes anything. The payload is a "live overlay"
 * and is explicitly NON-AUTHORITATIVE — a failure falls back to the fixture.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { mergeLiveness } from "@/lib/pulse/derive";
import type {
  EventSource,
  HubState,
  InfraSignal,
  LivenessSource,
  PulseEvent,
} from "@/lib/pulse/schema";
import { resolveEventLog, type InvalidEvent } from "@/lib/pulse/validate";

import { collectLiveness } from "./liveness";
import { collectSignals } from "./signals";

export interface ObserverPayload {
  hub: HubState;
  events: PulseEvent[];
  invalid: InvalidEvent[];
  /** Infrastructure signals — tool/host facts, kept separate from `events`. */
  signals: InfraSignal[];
  /** Whether `events` came from the local runtime log or the fixture. */
  eventSource: EventSource;
  /** Whether Hub node liveness is real or from the fixture. */
  livenessSource: LivenessSource;
  /** When this payload was assembled (not an audit timestamp). */
  generatedAt: string;
}

function fixturesDir(): string {
  return join(process.cwd(), "lib", "pulse", "fixtures");
}

/** The local runtime telemetry log written by `pulse-emit` (git-ignored). */
function localEventLogPath(): string {
  return join(process.cwd(), ".pulseos", "events.jsonl");
}

/**
 * Read the local runtime event log if it exists. Returns its raw content, or
 * `null` when there is no log (which triggers the fixture fallback). Read-only
 * and defensive — any read failure is treated as "no local log".
 */
function readLocalEventLog(): string | null {
  try {
    const path = localEventLogPath();
    return existsSync(path) ? readFileSync(path, "utf8") : null;
  } catch {
    return null;
  }
}

/**
 * Load the Observer payload: the fixture Hub plus the resolved event log
 * (local runtime log if non-empty, else the fixture). Read-only; no collectors
 * are started; no file is written.
 */
export function loadObserverPayload(): ObserverPayload {
  const dir = fixturesDir();
  const hub = JSON.parse(readFileSync(join(dir, "hub-state.json"), "utf8")) as HubState;
  const fixtureEvents = readFileSync(join(dir, "events.jsonl"), "utf8");

  const resolved = resolveEventLog(readLocalEventLog(), fixtureEvents);

  return {
    hub,
    events: resolved.events,
    invalid: resolved.invalid,
    eventSource: resolved.eventSource,
    signals: [],
    livenessSource: "fixture",
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Load the Observer payload with real read-only data merged in: liveness on
 * the Hub agent/tool nodes, and infrastructure signals. Liveness and signals
 * are collected in parallel and each fails closed — a failure leaves the
 * fixture value (Hub) or an empty list (signals). The event log is resolved by
 * `loadObserverPayload` and unaffected by liveness.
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
    livenessSource: liveness ? "live" : "fixture",
  };
}
