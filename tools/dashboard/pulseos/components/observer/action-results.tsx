"use client";

import { Cpu, ShieldCheck } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionResult, ActionStatus } from "@/lib/pulse/actions";
import { cn } from "@/lib/utils";

/** Compact `HH:MM:SS` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 19 ? ts.slice(11, 19) : ts;
}

const STATUS_PILL: Record<ActionStatus, string> = {
  completed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  rejected: "border-rose-500/30 bg-rose-500/10 text-rose-300",
};

/** One gateway run — a completed or rejected action result. */
function ResultRow({ result }: { result: ActionResult }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            result.status === "completed" ? "bg-emerald-400" : "bg-rose-400",
          )}
        />
        <span className="font-mono text-[10px] text-muted">{fmtTime(result.ran_at)}</span>
        <span className="font-mono text-[10px] text-accent">{result.action}</span>
        <span
          className={cn(
            "ml-auto rounded-full border px-1.5 text-[9px] font-medium",
            STATUS_PILL[result.status],
          )}
        >
          {result.status}
        </span>
      </div>
      <p className="mt-0.5 pl-3.5 text-[11px] text-slate-300">{result.detail}</p>
      <p className="mt-0.5 pl-3.5 font-mono text-[10px] text-muted">
        {result.request_id} · approval {result.approval_id}
      </p>
    </li>
  );
}

/**
 * The action-results panel — PulseOS Phase 12.
 *
 * Pure display. It shows `.pulseos/action-results.jsonl` — the outcome of each
 * gateway run, `completed` or `rejected`. The dashboard **runs nothing**:
 * there is no run button and no action control here. The gateway executes only
 * three no-op demo actions, only behind an approved `ApprovalIntent`, and only
 * from the manual `pulse-action` CLI. The panel reads the existing
 * `/api/observer` payload — no new route, no write path.
 */
export function ActionResults({ results }: { results: ActionResult[] }) {
  const completed = results.filter((r) => r.status === "completed").length;
  const rejected = results.filter((r) => r.status === "rejected").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-accent" />
          Action results
        </CardTitle>
        <span className="text-[11px] text-muted">
          {completed} completed
          {rejected > 0 && <span className="text-rose-300/80"> · {rejected} rejected</span>}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5">
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
          <p className="text-[10px] text-emerald-200/90">
            Safe execution prototype — the gateway runs only three no-op demo actions
            (<code className="text-slate-300">emit_event</code>,{" "}
            <code className="text-slate-300">dry_run_notification_preview</code>,{" "}
            <code className="text-slate-300">record_mock_decision</code>), only behind an
            approved approval intent, and only from the <code className="text-slate-300">pulse-action</code>{" "}
            CLI. No shell, no network, no side effect beyond the local result log. There is
            no run button here — the dashboard displays results; it executes nothing.
          </p>
        </div>

        {results.length === 0 ? (
          <p className="text-[11px] text-muted">
            no action results — run a demo action with{" "}
            <code className="text-slate-300">npm run action -- run …</code>
          </p>
        ) : (
          <ul className="space-y-1">
            {results.map((r) => (
              <ResultRow key={r.id} result={r} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
