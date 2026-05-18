import type { Metadata } from "next";

import { Header } from "@/components/header";
import { Observer } from "@/components/observer/observer";
import { loadConfig } from "@/lib/config";
import { deriveGraph } from "@/lib/pulse/derive";
import { loadObserverPayloadLive } from "@/lib/server/observer-source";

export const metadata: Metadata = {
  title: "PulseOS — Observer",
  description: "Read-only orchestration observer: node graph, event feed, strands. No actions.",
};

// Rendered per request — the page runs one-shot read-only liveness checks, so
// it must not be prerendered with build-time state.
export const dynamic = "force-dynamic";

/**
 * PulseOS Observer — a read-only orchestration observer.
 *
 * Data flows through the PulseObserverSource seam (`GET /api/observer` exposes
 * the same payload). Phase 2 Slice 2: the source merges real read-only
 * liveness onto the Hub nodes; the event log stays the curated fixture. The
 * page derives on the server (pure functions) and hands plain JSON to the
 * client tree. No live event collectors, no subprocesses, no action surface —
 * see docs/ai-os/pulseos/09-phase-1-observer.md and 10-phase-2-collectors.md.
 */
export default async function ObserverPage() {
  const config = loadConfig();
  const {
    hub,
    events,
    invalid,
    signals,
    approvals,
    actionResults,
    councilRuns,
    modelInvocations,
    feedback,
    feedbackSummary,
    webCalls,
    webCallSummary,
    phoneSends,
    phoneLiveSends,
    phoneLiveSummary,
    approvalGrants,
    controlResults,
    killSwitchEngaged,
    octogent,
    browserPlans,
    memorySummary,
    demoRuns,
    eventSource,
    livenessSource,
  } = await loadObserverPayloadLive();
  const graph = deriveGraph(hub, events);

  return (
    <main className="min-h-screen pb-12">
      <Header config={config} active="observer" />
      <Observer
        hub={hub}
        events={events}
        invalid={invalid}
        graph={graph}
        signals={signals}
        approvals={approvals}
        actionResults={actionResults}
        councilRuns={councilRuns}
        modelInvocations={modelInvocations}
        feedback={feedback}
        feedbackSummary={feedbackSummary}
        webCalls={webCalls}
        webCallSummary={webCallSummary}
        phoneSends={phoneSends}
        phoneLiveSends={phoneLiveSends}
        phoneLiveSummary={phoneLiveSummary}
        approvalGrants={approvalGrants}
        controlResults={controlResults}
        killSwitchEngaged={killSwitchEngaged}
        octogent={octogent}
        browserPlans={browserPlans}
        memorySummary={memorySummary}
        demoRuns={demoRuns}
        eventSource={eventSource}
        livenessSource={livenessSource}
      />
    </main>
  );
}
