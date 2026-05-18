import type { Metadata } from "next";

import { Header } from "@/components/header";
import { Observer } from "@/components/observer/observer";
import { loadConfig } from "@/lib/config";
import { deriveGraph } from "@/lib/pulse/derive";
import { loadObserverPayload } from "@/lib/server/observer-source";

export const metadata: Metadata = {
  title: "PulseOS — Observer (P1)",
  description: "Read-only orchestration observer: node graph, event feed, strands. Fixture data, no actions.",
};

/**
 * PulseOS Phase 1 "Observer" — a read-only orchestration observer.
 *
 * Data flows through the PulseObserverSource seam (`GET /api/observer` exposes
 * the same payload). The source validates and the page derives on the server
 * (pure functions), then hands plain JSON to the client tree. There are no
 * live collectors, no subprocesses, and no action surface — see
 * docs/ai-os/pulseos/09-phase-1-observer.md and 10-phase-2-collectors.md.
 */
export default function ObserverPage() {
  const config = loadConfig();
  const { hub, events, invalid } = loadObserverPayload();
  const graph = deriveGraph(hub, events);

  return (
    <main className="min-h-screen pb-12">
      <Header config={config} active="observer" />
      <Observer hub={hub} events={events} invalid={invalid} graph={graph} />
    </main>
  );
}
