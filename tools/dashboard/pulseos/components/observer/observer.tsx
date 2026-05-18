"use client";

import { useState } from "react";

import { Eye, ShieldCheck } from "lucide-react";

import { DetailPanel } from "@/components/observer/detail-panel";
import { EventFeed } from "@/components/observer/event-feed";
import { NodeGraph } from "@/components/observer/node-graph";
import { RailAudit } from "@/components/observer/rail-audit";
import { StrandChecklist } from "@/components/observer/strand-checklist";
import { deriveStrandProgress, strandForProject } from "@/lib/pulse/derive";
import type { HubState, PulseEvent, PulseGraph } from "@/lib/pulse/schema";
import type { InvalidEvent } from "@/lib/pulse/validate";

/** The persistent safety rail — Phase, mode, and the no-action-surface fact. */
function SafetyRail({ phase }: { phase: string }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-accent/25 bg-accent/10 px-3 py-2 text-[11px]">
      <span className="inline-flex items-center gap-1.5 font-semibold text-accent">
        <ShieldCheck className="h-3.5 w-3.5" />
        {phase}
      </span>
      <span className="text-slate-300">read-only</span>
      <span className="text-muted">·</span>
      <span className="text-slate-300">fixture data</span>
      <span className="text-muted">·</span>
      <span className="text-slate-300">no live collectors</span>
      <span className="text-muted">·</span>
      <span className="font-medium text-rose-300/90">actions unavailable</span>
    </div>
  );
}

/**
 * PulseOS Observer — the Phase 1 read-only orchestration observer.
 *
 * Renders the derived graph, the event feed, a detail panel, the active
 * strand, and the rail audit from fixture data. It holds only UI selection
 * state; it never mutates Hub state and exposes no action controls
 * (docs/ai-os/pulseos/09-phase-1-observer.md).
 */
export function Observer({
  hub,
  events,
  invalid,
  graph,
}: {
  hub: HubState;
  events: PulseEvent[];
  invalid: InvalidEvent[];
  graph: PulseGraph;
}) {
  const primaryTask = hub.tasks[0];
  const [selectedId, setSelectedId] = useState<string>(
    primaryTask?.id ?? graph.nodes[0]?.id ?? "",
  );
  const selected = graph.nodes.find((n) => n.id === selectedId) ?? null;

  const strand = primaryTask ? strandForProject(primaryTask.project) : null;
  const strandStates =
    strand && primaryTask ? deriveStrandProgress(strand, primaryTask.id, events) : [];

  return (
    <div className="mx-auto max-w-7xl px-6 pt-5">
      <div className="mb-3 flex items-center gap-2">
        <Eye className="h-4 w-4 text-accent" />
        <h2 className="text-sm font-semibold text-slate-100">Observer</h2>
        <span className="text-[11px] text-muted">
          orchestration observer · {hub.tasks.length} task · {events.length} events
        </span>
      </div>

      <SafetyRail phase={hub.phase} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <NodeGraph graph={graph} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <EventFeed events={events} invalid={invalid} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <DetailPanel node={selected} hub={hub} events={events} />
        {strand && <StrandChecklist strand={strand} states={strandStates} />}
        <RailAudit />
      </div>
    </div>
  );
}
