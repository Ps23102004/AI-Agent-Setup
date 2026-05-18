"use client";

import { AlertTriangle, Activity } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { EventSource, SessionLedgerEntry } from "@/lib/pulse/schema";
import { statusPill } from "@/lib/pulse/ui";
import { cn } from "@/lib/utils";

/** Compact `YYYY-MM-DD HH:MM` rendering of an ISO timestamp. */
function fmtTs(ts: string): string {
  return ts.length >= 16 ? `${ts.slice(0, 10)} ${ts.slice(11, 16)}` : ts;
}

function Pill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
        statusPill(status),
      )}
    >
      {status}
    </span>
  );
}

/** One run's current state — derived entirely from the event log. */
function LedgerRow({ entry }: { entry: SessionLedgerEntry }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 p-2.5">
      <div className="flex items-center gap-2">
        <span className="truncate text-[12px] font-semibold text-slate-100">{entry.title}</span>
        <Pill status={entry.status} />
        <span className="ml-auto shrink-0 font-mono text-[10px] text-muted">{entry.project}</span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-muted">
        <span>
          rail <span className="font-mono text-slate-300">{entry.currentRail}</span>
        </span>
        <span>·</span>
        <span>
          {entry.strandName}{" "}
          <span className="text-slate-300">
            {entry.stepsDone}/{entry.stepsTotal}
          </span>
        </span>
        <span>·</span>
        <span>{entry.eventCount} events</span>
        <span>·</span>
        <span className="font-mono">{fmtTs(entry.lastTs)}</span>
        {!entry.registered && (
          <span className="text-amber-300/80">· unregistered task</span>
        )}
      </div>

      <p className="mt-1 text-[11px] text-slate-300">
        <span className="font-mono text-[10px] text-accent">{entry.lastEventType}</span> —{" "}
        {entry.lastSummary}
      </p>

      {entry.missingCheckpoints.length > 0 && (
        <div className="mt-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1">
          <div className="flex items-center gap-1 text-[10px] font-medium text-amber-300">
            <AlertTriangle className="h-3 w-3" />
            {entry.missingCheckpoints.length} checkpoint
            {entry.missingCheckpoints.length > 1 ? "s" : ""} never emitted
          </div>
          <ul className="mt-0.5 space-y-0.5">
            {entry.missingCheckpoints.map((c) => (
              <li key={c} className="text-[10px] text-amber-200/80">
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

/**
 * The session ledger — "what is each PulseOS run doing right now?". One row
 * per distinct `task_id` in the event log, ordered active-runs-first.
 *
 * Pure display. Every value (status, strand progress, missing checkpoints) is
 * derived upstream from the append-only log — this component stores nothing,
 * triggers nothing, and exposes no run controls. A missing checkpoint is a
 * log gap, not an action item.
 */
export function SessionLedger({
  entries,
  eventSource,
}: {
  entries: SessionLedgerEntry[];
  eventSource: EventSource;
}) {
  const active = entries.filter((e) => e.status !== "done" && e.status !== "failed").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Activity className="h-3.5 w-3.5 text-accent" />
          Session ledger
        </CardTitle>
        <span className="text-[11px] text-muted">
          {entries.length} run{entries.length === 1 ? "" : "s"} · {active} active ·{" "}
          <span className={eventSource === "local" ? "text-emerald-300" : undefined}>
            {eventSource}
          </span>
        </span>
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-[11px] text-muted">no runs in the event log</p>
        ) : (
          <ul className="space-y-2">
            {entries.map((e) => (
              <LedgerRow key={e.taskId} entry={e} />
            ))}
          </ul>
        )}
        <p className="mt-3 border-t border-border pt-2 text-[10px] text-muted">
          Current-run view — derived from the append-only event log. Read-only: no
          run controls, no checkpoint is executable.
        </p>
      </CardContent>
    </Card>
  );
}
