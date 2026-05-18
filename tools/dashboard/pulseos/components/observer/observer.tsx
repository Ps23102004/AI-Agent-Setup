"use client";

import { useState } from "react";

import { Eye, ShieldCheck } from "lucide-react";

import { ActionResults } from "@/components/observer/action-results";
import { AdvisoryFeed } from "@/components/observer/advisory-feed";
import { ApprovalBridge } from "@/components/observer/approval-bridge";
import { BrowserPlans } from "@/components/observer/browser-plans";
import { ApprovalStatus } from "@/components/observer/approval-status";
import { ControlledActions } from "@/components/observer/controlled-actions";
import { CouncilRoles } from "@/components/observer/council-roles";
import { CouncilTimeline } from "@/components/observer/council-timeline";
import { DemoTimeline } from "@/components/observer/demo-timeline";
import { DetailPanel } from "@/components/observer/detail-panel";
import { EventFeed } from "@/components/observer/event-feed";
import { FeedbackPanel } from "@/components/observer/feedback-panel";
import { MemoryLinks } from "@/components/observer/memory-links";
import { MemoryPanel } from "@/components/observer/memory-panel";
import { ModelRuns } from "@/components/observer/model-runs";
import { NeuralBrain } from "@/components/observer/neural-brain";
import { NeuralRails } from "@/components/observer/neural-rails";
import { NodeGraph } from "@/components/observer/node-graph";
import { OctogentPanel } from "@/components/observer/octogent-panel";
import { NotificationReadiness } from "@/components/observer/notification-readiness";
import { NotificationTransport } from "@/components/observer/notification-transport";
import { PhoneLive } from "@/components/observer/phone-live";
import { PhoneSends } from "@/components/observer/phone-sends";
import { RailAudit } from "@/components/observer/rail-audit";
import { SessionLedger } from "@/components/observer/session-ledger";
import { SignalsStrip } from "@/components/observer/signals-strip";
import { StrandChecklist } from "@/components/observer/strand-checklist";
import { WebCalls } from "@/components/observer/web-calls";
import {
  deriveAdvisoryEvents,
  deriveMemoryLinks,
  deriveSessionLedger,
  deriveStrandProgress,
  strandForProject,
} from "@/lib/pulse/derive";
import type { ActionResult } from "@/lib/pulse/actions";
import type { ApprovalIntent } from "@/lib/pulse/approvals";
import type { ApprovalGrant } from "@/lib/pulse/approval-bridge";
import type { BrowserPlan } from "@/lib/pulse/browser-plan";
import type { CouncilRun, LocalModelFeedback } from "@/lib/pulse/council";
import type { ControlledActionResult } from "@/lib/pulse/controlled-actions";
import type { DemoRun } from "@/lib/pulse/demo";
import type { FeedbackSummary } from "@/lib/pulse/feedback";
import type { MemorySummary } from "@/lib/pulse/memory";
import { deriveBrainGraph } from "@/lib/pulse/neural-brain";
import type { ModelInvocation } from "@/lib/pulse/model-adapter";
import type { OctogentState } from "@/lib/pulse/octogent";
import type { PhoneLiveSendRecord, PhoneLiveSummary } from "@/lib/pulse/phone-live";
import type { WebCallSummary, WebProviderCall } from "@/lib/pulse/web-provider";
import { deriveNotifications } from "@/lib/pulse/notify";
import type { PhoneSendRecord } from "@/lib/pulse/phone-dispatch";
import type {
  EventSource,
  HubState,
  InfraSignal,
  LivenessSource,
  PulseEvent,
  PulseGraph,
} from "@/lib/pulse/schema";
import type { InvalidEvent } from "@/lib/pulse/validate";

/** The persistent safety rail — Phase, data mode, kill switch, no-action fact. */
function SafetyRail({
  phase,
  eventSource,
  livenessSource,
  killSwitchEngaged,
}: {
  phase: string;
  eventSource: EventSource;
  livenessSource: LivenessSource;
  killSwitchEngaged: boolean;
}) {
  const liveEvents = eventSource === "local";
  const liveLiveness = livenessSource === "live";
  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-accent/25 bg-accent/10 px-3 py-2 text-[11px]">
      <span className="inline-flex items-center gap-1.5 font-semibold text-accent">
        <ShieldCheck className="h-3.5 w-3.5" />
        {phase}
      </span>
      <span className="text-slate-300">read-only</span>
      <span className="text-muted">·</span>
      <span className="text-slate-300">
        events:{" "}
        <span className={liveEvents ? "text-emerald-300" : undefined}>
          {liveEvents ? "local" : "fixture"}
        </span>
      </span>
      <span className="text-muted">·</span>
      <span className="text-slate-300">
        liveness:{" "}
        <span className={liveLiveness ? "text-emerald-300" : undefined}>
          {liveLiveness ? "live" : "fixture"}
        </span>
      </span>
      <span className="text-muted">·</span>
      <span className="text-slate-300">
        kill switch:{" "}
        <span className={killSwitchEngaged ? "font-semibold text-rose-300" : "text-emerald-300"}>
          {killSwitchEngaged ? "ENGAGED" : "clear"}
        </span>
      </span>
      <span className="text-muted">·</span>
      <span className="font-medium text-rose-300/90">no action surface on this page</span>
    </div>
  );
}

/**
 * PulseOS Observer — the read-only orchestration observer.
 *
 * Renders the derived graph, the event feed, a detail panel, the active
 * strand, and the rail audit. Tool/agent node liveness can be real (Phase 2
 * Slice 2); the event log stays the curated fixture. It holds only UI
 * selection state; it never mutates Hub state and exposes no action controls
 * (docs/ai-os/pulseos/09-phase-1-observer.md, 10-phase-2-collectors.md).
 */
export function Observer({
  hub,
  events,
  invalid,
  graph,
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
}: {
  hub: HubState;
  events: PulseEvent[];
  invalid: InvalidEvent[];
  graph: PulseGraph;
  signals: InfraSignal[];
  approvals: ApprovalIntent[];
  actionResults: ActionResult[];
  councilRuns: CouncilRun[];
  modelInvocations: ModelInvocation[];
  feedback: LocalModelFeedback[];
  feedbackSummary: FeedbackSummary;
  webCalls: WebProviderCall[];
  webCallSummary: WebCallSummary;
  phoneSends: PhoneSendRecord[];
  phoneLiveSends: PhoneLiveSendRecord[];
  phoneLiveSummary: PhoneLiveSummary;
  approvalGrants: ApprovalGrant[];
  controlResults: ControlledActionResult[];
  killSwitchEngaged: boolean;
  octogent: OctogentState;
  browserPlans: BrowserPlan[];
  memorySummary: MemorySummary;
  demoRuns: DemoRun[];
  eventSource: EventSource;
  livenessSource: LivenessSource;
}) {
  const primaryTask = hub.tasks[0];
  const [selectedId, setSelectedId] = useState<string>(
    primaryTask?.id ?? graph.nodes[0]?.id ?? "",
  );
  const selected = graph.nodes.find((n) => n.id === selectedId) ?? null;

  const strand = primaryTask ? strandForProject(primaryTask.project) : null;
  const strandStates =
    strand && primaryTask ? deriveStrandProgress(strand, primaryTask.id, events) : [];
  const ledger = deriveSessionLedger(hub, events);
  const memoryLinks = deriveMemoryLinks(hub, events);
  const advisoryEvents = deriveAdvisoryEvents(events);
  const notifications = deriveNotifications(events);
  const neuralCounts = {
    modelInvocations: modelInvocations.length,
    councilRuns: councilRuns.length,
    phoneSends: phoneSends.length,
    controlResults: controlResults.length,
    approvalGrants: approvalGrants.length,
  };
  // Phase 27 — the neural-brain graph is derived client-side from the real
  // payload counts already in props; no fabricated state, no extra payload.
  const brainGraph = deriveBrainGraph({
    ...neuralCounts,
    feedback: feedback.length,
    webCalls: webCalls.length,
    memoryItems: memorySummary.total,
  });

  return (
    <div className="mx-auto max-w-7xl px-6 pt-5">
      <div className="mb-3 flex items-center gap-2">
        <Eye className="h-4 w-4 text-accent" />
        <h2 className="text-sm font-semibold text-slate-100">Observer</h2>
        <span className="text-[11px] text-muted">
          orchestration observer · {hub.tasks.length} task · {events.length} events
        </span>
      </div>

      <SafetyRail
        phase={hub.phase}
        eventSource={eventSource}
        livenessSource={livenessSource}
        killSwitchEngaged={killSwitchEngaged}
      />

      <SessionLedger entries={ledger} eventSource={eventSource} />

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <NodeGraph graph={graph} selectedId={selectedId} onSelect={setSelectedId} />
        </div>
        <EventFeed events={events} invalid={invalid} />
      </div>

      <div className="mt-4">
        <SignalsStrip signals={signals} />
      </div>

      <div className="mt-4">
        <NeuralRails counts={neuralCounts} octogent={octogent} />
      </div>

      <div className="mt-4">
        <NeuralBrain graph={brainGraph} />
      </div>

      <div className="mt-4">
        <OctogentPanel octogent={octogent} />
      </div>

      <div className="mt-4">
        <MemoryPanel summary={memorySummary} />
      </div>

      <div className="mt-4">
        <MemoryLinks links={memoryLinks} />
      </div>

      <div className="mt-4">
        <AdvisoryFeed events={advisoryEvents} />
      </div>

      <div className="mt-4">
        <NotificationReadiness notifications={notifications} />
      </div>

      <div className="mt-4">
        <NotificationTransport />
      </div>

      <div className="mt-4">
        <PhoneSends sends={phoneSends} />
      </div>

      <div className="mt-4">
        <PhoneLive sends={phoneLiveSends} summary={phoneLiveSummary} />
      </div>

      <div className="mt-4">
        <CouncilRoles />
      </div>

      <div className="mt-4">
        <CouncilTimeline runs={councilRuns} />
      </div>

      <div className="mt-4">
        <ModelRuns invocations={modelInvocations} />
      </div>

      <div className="mt-4">
        <WebCalls calls={webCalls} summary={webCallSummary} />
      </div>

      <div className="mt-4">
        <FeedbackPanel feedback={feedback} summary={feedbackSummary} />
      </div>

      <div className="mt-4">
        <ApprovalStatus approvals={approvals} />
      </div>

      <div className="mt-4">
        <ApprovalBridge grants={approvalGrants} />
      </div>

      <div className="mt-4">
        <ControlledActions results={controlResults} killSwitchEngaged={killSwitchEngaged} />
      </div>

      <div className="mt-4">
        <BrowserPlans plans={browserPlans} />
      </div>

      <div className="mt-4">
        <DemoTimeline runs={demoRuns} />
      </div>

      <div className="mt-4">
        <ActionResults results={actionResults} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <DetailPanel node={selected} hub={hub} events={events} />
        {strand && <StrandChecklist strand={strand} states={strandStates} />}
        <RailAudit />
      </div>
    </div>
  );
}
