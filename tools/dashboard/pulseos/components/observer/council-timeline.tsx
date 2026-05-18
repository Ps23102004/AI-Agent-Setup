"use client";

import { CheckCircle2, CircleSlash, GitPullRequestArrow, Users } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deriveCouncilTimeline,
  type CouncilRun,
  type CouncilTimelineEvent,
} from "@/lib/pulse/council";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Colour for a turn/Codex verdict shown on a timeline row. */
function verdictClass(verdict: string | null): string {
  switch (verdict) {
    case "accepted":
    case "approved":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "rejected":
    case "blocked":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
    case "improved":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "pending":
      return "border-slate-500/30 bg-slate-500/10 text-slate-300";
    default:
      return "";
  }
}

/** One derived timeline event row. */
function TimelineRow({ event }: { event: CouncilTimelineEvent }) {
  return (
    <li className="flex items-start gap-2 text-[10px]">
      <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/60" />
      <span className="font-mono text-[9px] text-accent">{event.type}</span>
      <span className="text-slate-300">{event.summary}</span>
      {event.verdict && (
        <span
          className={`ml-auto shrink-0 rounded-full border px-1.5 text-[9px] font-medium ${verdictClass(
            event.verdict,
          )}`}
        >
          {event.verdict}
        </span>
      )}
    </li>
  );
}

/** One council run — its header facts plus the derived 6-type timeline. */
function CouncilRunCard({ run }: { run: CouncilRun }) {
  const timeline = deriveCouncilTimeline(run);
  const finalized = run.status === "finalized";
  const blocked = run.codexVerdict === "blocked";

  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {finalized ? (
          blocked ? (
            <CircleSlash className="h-3.5 w-3.5 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          )
        ) : (
          <GitPullRequestArrow className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        )}
        <span className="text-[11px] font-medium text-slate-100">{run.title}</span>
        <span className="font-mono text-[9px] text-muted">{run.id}</span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {run.kind}
        </span>
        <span className="ml-auto font-mono text-[9px] text-muted">
          {fmtTime(run.requestedAt)}
        </span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2 pl-5 text-[10px] text-muted">
        <span>status: {run.status}</span>
        <span>·</span>
        <span>
          Codex:{" "}
          <span
            className={`rounded-full border px-1.5 text-[9px] font-medium ${verdictClass(
              run.codexVerdict,
            )}`}
          >
            {run.codexVerdict}
          </span>
        </span>
        <span>·</span>
        <span>{run.turns.length} turns</span>
      </div>

      <ul className="mt-1.5 space-y-1 pl-5">
        {timeline.map((event) => (
          <TimelineRow key={event.seq} event={event} />
        ))}
      </ul>

      {run.feedbackNotes.trim().length > 0 && (
        <p className="mt-1.5 ml-5 rounded border border-amber-500/20 bg-amber-500/5 px-2 py-1 text-[10px] text-amber-200/80">
          feedback: {run.feedbackNotes}
        </p>
      )}
      {finalized && run.finalDecision.trim().length > 0 && (
        <p className="mt-1 ml-5 text-[10px] text-slate-400">
          final: {run.finalDecision}
        </p>
      )}
    </li>
  );
}

/**
 * The AI Council timeline panel — PulseOS Phase 14.
 *
 * Pure, read-only display. For each recorded `CouncilRun` it shows the run's
 * facts (kind, status, Codex verdict) and the derived 6-type timeline — which
 * model was asked, its role, the reviewer verdict (accepted / rejected /
 * improved), and whether Codex approved or blocked the run.
 *
 * It is a VISIBILITY surface only. There is no run button, no model-call
 * control, and no dispatch path. PulseOS *describes* a council run; it never
 * calls a model and never routes work. Council runs are recorded by the manual
 * `pulse-council` CLI (docs/ai-os/pulseos/28-phase-14-ai-council-runtime.md).
 */
export function CouncilTimeline({ runs }: { runs: CouncilRun[] }) {
  const finalized = runs.filter((r) => r.status === "finalized").length;
  const active = runs.length - finalized;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Users className="h-3.5 w-3.5 text-accent" />
          AI Council timeline
        </CardTitle>
        <span className="text-[11px] text-muted">
          {runs.length} run{runs.length === 1 ? "" : "s"} · {active} active · {finalized}{" "}
          finalized · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Council runs are append-only observability records. PulseOS records and
          displays a multi-model deliberation — it never calls a model, never
          routes work, and never executes a model&apos;s output. Claude + Codex
          review is the trust boundary.
        </p>
        {runs.length === 0 ? (
          <p className="text-[11px] text-muted">
            no council runs recorded — run{" "}
            <code className="text-slate-300">npm run council -- route --kind coding</code> to
            see the routing matrix
          </p>
        ) : (
          <ul className="space-y-2">
            {runs.map((run) => (
              <CouncilRunCard key={run.id} run={run} />
            ))}
          </ul>
        )}
        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 14 AI Council runtime prototype. The 6 council event
          types are separate from the 15-type PulseEvent schema; a council
          record never enters the event log and never becomes an action.
        </p>
      </CardContent>
    </Card>
  );
}
