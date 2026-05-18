"use client";

import { ClipboardCheck, ShieldQuestion } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ApprovalIntent, ApprovalStatus } from "@/lib/pulse/approvals";
import { cn } from "@/lib/utils";

/** Compact `YYYY-MM-DD HH:MM` rendering of an ISO timestamp. */
function fmtTs(ts: string): string {
  return ts.length >= 16 ? `${ts.slice(0, 10)} ${ts.slice(11, 16)}` : ts;
}

const STATUS_PILL: Record<ApprovalStatus, string> = {
  pending: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  approved: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  rejected: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  expired: "border-slate-600/40 bg-slate-600/15 text-slate-400",
};

const RISK_TEXT: Record<string, string> = {
  low: "text-slate-400",
  medium: "text-amber-300/90",
  high: "text-orange-300",
  critical: "text-rose-300",
};

function StatusPill({ status }: { status: ApprovalStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
        STATUS_PILL[status],
      )}
    >
      {status}
    </span>
  );
}

/** One captured approval intent — request, risk, decision. */
function ApprovalRow({ intent }: { intent: ApprovalIntent }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 p-2.5">
      <div className="flex items-center gap-2">
        <span className="truncate font-mono text-[11px] font-semibold text-slate-100">
          {intent.requested_action}
        </span>
        <StatusPill status={intent.status} />
        <span className={cn("ml-auto text-[10px] font-medium", RISK_TEXT[intent.risk] ?? "text-muted")}>
          risk: {intent.risk}
        </span>
      </div>

      <p className="mt-1 text-[11px] text-slate-300">{intent.summary}</p>

      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] text-muted">
        <span className="font-mono">{intent.id}</span>
        <span>·</span>
        <span>{intent.task_id}</span>
        <span>·</span>
        <span>created {fmtTs(intent.created_at)}</span>
        {intent.decided_at && (
          <>
            <span>·</span>
            <span>
              {intent.status} {fmtTs(intent.decided_at)}
              {intent.decided_by ? ` by ${intent.decided_by}` : ""}
            </span>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * The approval-queue panel — PulseOS Phase 10.
 *
 * Pure display. It shows the folded `.pulseos/approval-ledger.jsonl`: each
 * captured approval intent and its current status. This is **capture, not
 * release**: an approval records that a human was asked and what they decided
 * — it never executes anything, and an `approved` row releases no work on its
 * own. There is no decide button here; decisions are captured by the
 * `pulse-approval` CLI. The panel reads the existing `/api/observer` payload.
 */
export function ApprovalStatus({ approvals }: { approvals: ApprovalIntent[] }) {
  const pending = approvals.filter((a) => a.status === "pending").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <ClipboardCheck className="h-3.5 w-3.5 text-accent" />
          Approval queue
        </CardTitle>
        <span className="text-[11px] text-muted">
          {approvals.length} intent{approvals.length === 1 ? "" : "s"}
          {pending > 0 && <span className="text-amber-300/80"> · {pending} pending</span>}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5">
          <ShieldQuestion className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <p className="text-[10px] text-amber-200/90">
            Capture only — PulseOS records that a human was asked to approve an action and
            what they decided. An approval never executes or releases work; the action
            layer (Phases 11–12) is gated separately. Decisions are captured by the
            <code className="px-1 text-slate-300">pulse-approval</code> CLI — there is no
            decide button here.
          </p>
        </div>

        {approvals.length === 0 ? (
          <p className="text-[11px] text-muted">
            no approvals — capture one with{" "}
            <code className="text-slate-300">npm run approval -- create …</code>
          </p>
        ) : (
          <ul className="space-y-2">
            {approvals.map((a) => (
              <ApprovalRow key={a.id} intent={a} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
