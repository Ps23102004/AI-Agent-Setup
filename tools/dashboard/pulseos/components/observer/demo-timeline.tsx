"use client";

import { PlayCircle, CheckCircle2, Eye, Ban, MinusCircle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DemoRun, DemoStep, DemoStepStatus } from "@/lib/pulse/demo";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Icon + class per demo step status. */
function stepStyle(status: DemoStepStatus) {
  switch (status) {
    case "completed":
      return { Icon: CheckCircle2, cls: "text-emerald-400" };
    case "preview":
      return { Icon: Eye, cls: "text-sky-400" };
    case "blocked":
      return { Icon: Ban, cls: "text-rose-400" };
    default:
      return { Icon: MinusCircle, cls: "text-slate-500" };
  }
}

/** One demo step row. */
function StepRow({ step }: { step: DemoStep }) {
  const { Icon, cls } = stepStyle(step.status);
  return (
    <li className="flex items-start gap-2 text-[10px]">
      <Icon className={`mt-[1px] h-3 w-3 shrink-0 ${cls}`} />
      <span className="font-mono text-[9px] text-accent">{step.kind}</span>
      <span className="text-slate-300">{step.detail}</span>
      <span className="ml-auto shrink-0 text-[9px] text-muted">{step.phase}</span>
    </li>
  );
}

/** One recorded demo run — its 12-step walkthrough. */
function DemoRunCard({ run }: { run: DemoRun }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <PlayCircle className="h-3.5 w-3.5 shrink-0 text-accent" />
        <span className="text-[11px] font-medium text-slate-100">{run.title}</span>
        <span className="font-mono text-[9px] text-muted">{run.id}</span>
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(run.startedAt)}</span>
      </div>
      <p className="mt-1 pl-5 text-[10px] text-slate-300">{run.outcome}</p>
      <ul className="mt-1.5 space-y-1 pl-5">
        {run.steps.map((step) => (
          <StepRow key={step.seq} step={step} />
        ))}
      </ul>
    </li>
  );
}

/**
 * The supervised-demo timeline — PulseOS Phase 23.
 *
 * Pure, read-only display. Each row is a `DemoRun` — a 12-step supervised
 * walkthrough that exercised every Phase 15–22 capability in order. The demo is
 * local-only, non-destructive (its action step is a dry-run), and stoppable;
 * it pushes nothing. Recorded by the manual `pulse-demo` CLI.
 */
export function DemoTimeline({ runs }: { runs: DemoRun[] }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <PlayCircle className="h-3.5 w-3.5 text-accent" />
          Supervised demo
        </CardTitle>
        <span className="text-[11px] text-muted">
          {runs.length} run{runs.length === 1 ? "" : "s"} · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 23 — one safe end-to-end walkthrough: task → routing → model
          output → Claude review → Codex review → Octogent → GitNexus → tests →
          memory → notification preview → approval → safe action. Local-only,
          supervised, non-destructive — the action step is a dry-run and honours
          the kill switch. Nothing is pushed.
        </p>
        {runs.length === 0 ? (
          <p className="text-[11px] text-muted">
            no demo runs recorded — run{" "}
            <code className="text-slate-300">npm run demo -- run</code>
          </p>
        ) : (
          <ul className="space-y-2">
            {runs.map((run) => (
              <DemoRunCard key={run.id} run={run} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
