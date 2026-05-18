import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Metadata } from "next";

import { Header } from "@/components/header";
import { Observer } from "@/components/observer/observer";
import { loadConfig } from "@/lib/config";
import { deriveGraph } from "@/lib/pulse/derive";
import type { HubState } from "@/lib/pulse/schema";
import { parseEventLog } from "@/lib/pulse/validate";

export const metadata: Metadata = {
  title: "PulseOS — Observer (P1)",
  description: "Read-only orchestration observer: node graph, event feed, strands. Fixture data, no actions.",
};

/**
 * PulseOS Phase 1 "Observer" — a read-only orchestration observer.
 *
 * Reads the local Hub-state file and the append-only event log, validates and
 * derives on the server (pure functions), and hands plain JSON to the client
 * tree. There are no live collectors, no subprocesses, and no action surface —
 * see docs/ai-os/pulseos/09-phase-1-observer.md.
 */
export default function ObserverPage() {
  const config = loadConfig();
  const fixtures = join(process.cwd(), "lib", "pulse", "fixtures");

  const hub = JSON.parse(readFileSync(join(fixtures, "hub-state.json"), "utf8")) as HubState;
  const { events, invalid } = parseEventLog(readFileSync(join(fixtures, "events.jsonl"), "utf8"));
  const graph = deriveGraph(hub, events);

  return (
    <main className="min-h-screen pb-12">
      <Header config={config} active="observer" />
      <Observer hub={hub} events={events} invalid={invalid} graph={graph} />
    </main>
  );
}
