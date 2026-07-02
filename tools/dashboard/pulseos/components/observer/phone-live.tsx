"use client";

import { CheckCircle2, CircleSlash, MessageCircle, Send, TestTube2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LiveSendStatus, PhoneLiveSendRecord, PhoneLiveSummary } from "@/lib/pulse/phone-live";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Icon + class per live-send status. */
function statusStyle(status: LiveSendStatus) {
  switch (status) {
    case "delivered":
      return { Icon: CheckCircle2, cls: "text-emerald-400", badge: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" };
    case "failed":
      return { Icon: CircleSlash, cls: "text-rose-400", badge: "border-rose-500/30 bg-rose-500/10 text-rose-300" };
    case "blocked":
      return { Icon: CircleSlash, cls: "text-rose-400", badge: "border-rose-500/30 bg-rose-500/10 text-rose-300" };
    default:
      return { Icon: TestTube2, cls: "text-slate-400", badge: "border-slate-500/30 bg-slate-500/10 text-slate-300" };
  }
}

/** One recorded live-send attempt. */
function LiveSendCard({ rec }: { rec: PhoneLiveSendRecord }) {
  const { Icon, cls, badge } = statusStyle(rec.status);
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} />
        <span className="text-[11px] font-medium text-slate-100">{rec.event}</span>
        <span className={`rounded-full border px-1.5 text-[9px] font-medium ${badge}`}>
          {rec.status}
        </span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {rec.mode}
        </span>
        <span className="font-mono text-[9px] text-muted">
          {rec.gatesMet}/{rec.gatesTotal} gates
        </span>
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(rec.ranAt)}</span>
      </div>
      <p className="mt-1 pl-5 text-[10px] text-slate-300">
        {rec.title} — {rec.body}
      </p>
      <p className="mt-0.5 pl-5 text-[10px] text-muted">
        to: {rec.recipientLabel} · delivered: {rec.delivered ? "yes" : "no"}
      </p>
      {rec.note.trim().length > 0 && (
        <p className="mt-0.5 pl-5 text-[10px] text-slate-400">note: {rec.note}</p>
      )}
    </li>
  );
}

/**
 * The gated live-notification panel — PulseOS Phase 26.
 *
 * Pure, read-only display. Each row is a `PhoneLiveSendRecord` — one outbound
 * checkpoint-notification attempt recorded by the manual `pulse-phone-live`
 * CLI. The status is honest: `delivered` (a live send succeeded), `failed` (a
 * live send was attempted and failed), `dry-run` (readiness gates unmet — the
 * message was rendered, not sent), or `blocked`.
 *
 * A live send needs ALL 9 OpenClaw/iMessage readiness gates met. Outbound-only
 * — there is no inbound surface, no reply reader, no command path. The
 * dashboard transmits nothing; only the operator-invoked CLI does.
 */
export function PhoneLive({
  sends,
  summary,
}: {
  sends: PhoneLiveSendRecord[];
  summary: PhoneLiveSummary;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <MessageCircle className="h-3.5 w-3.5 text-accent" />
          Live phone notifications
        </CardTitle>
        <span className="text-[11px] text-muted">
          {summary.total} attempt{summary.total === 1 ? "" : "s"} · {summary.delivered} delivered ·{" "}
          {summary.dryRun} dry-run · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 26 — the gated live outbound-notification path. A real send needs
          ALL 9 Hermes (OpenClaw)/iMessage readiness gates met (canonical build, Full Disk
          Access, iMessage health, recipient allowlist, approval grant,{" "}
          <code>--live</code>, …); one unmet or unknown gate keeps it{" "}
          <span className="text-slate-300">dry-run</span>. Outbound-only — no
          inbound reader, no reply parser, no command path. The dashboard shows{" "}
          <span className="text-emerald-300">delivered</span> /{" "}
          <span className="text-rose-300">failed</span> /{" "}
          <span className="text-slate-300">dry-run</span> honestly.
        </p>
        {sends.length === 0 ? (
          <p className="flex items-center gap-1.5 text-[11px] text-muted">
            <Send className="h-3 w-3" />
            no live-send attempts — run{" "}
            <code className="text-slate-300">npm run phone-live -- probe</code> to see the gate
            matrix
          </p>
        ) : (
          <ul className="space-y-2">
            {sends.map((rec) => (
              <LiveSendCard key={rec.id} rec={rec} />
            ))}
          </ul>
        )}
        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 26 gated live notifications. Outbound-only; no inbound
          phone control, no reply parsing, no Messages-history read. A live send
          stays Codex- and operator-gated behind every readiness gate.
        </p>
      </CardContent>
    </Card>
  );
}
