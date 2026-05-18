"use client";

import { Smartphone, BellRing, BellOff } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PhoneSendRecord } from "@/lib/pulse/phone-dispatch";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** One recorded phone send — its rendered outbound text + audit facts. */
function SendCard({ rec }: { rec: PhoneSendRecord }) {
  const blocked = rec.status === "blocked";
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {rec.priority === "attention" ? (
          <BellRing className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        ) : (
          <BellOff className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
        <span className="text-[11px] font-medium text-slate-100">{rec.title}</span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {rec.event}
        </span>
        <span
          className={`rounded-full border px-1.5 text-[9px] font-medium ${
            blocked
              ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
              : "border-slate-500/30 bg-slate-500/10 text-slate-300"
          }`}
        >
          {rec.status}
        </span>
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(rec.ranAt)}</span>
      </div>
      <p className="mt-1 pl-5 text-[10px] text-slate-300">{rec.body}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 pl-5 text-[10px] text-muted">
        <span>mode: {rec.mode}</span>
        <span>·</span>
        <span>delivered: {String(rec.delivered)}</span>
        {rec.approvalId && (
          <>
            <span>·</span>
            <span>approval: {rec.approvalId}</span>
          </>
        )}
      </div>
    </li>
  );
}

/**
 * The outbound phone-sends panel — PulseOS Phase 17.
 *
 * Pure, read-only display. Each row is a `PhoneSendRecord` — an append-only
 * audit entry for one outbound workflow notification, rendered as a dry-run
 * preview. `delivered` is always `false`: PulseOS transmits nothing. There is
 * no inbound surface — no reply, no command. Sends are recorded by the manual
 * `pulse-phone` CLI.
 */
export function PhoneSends({ sends }: { sends: PhoneSendRecord[] }) {
  const previewed = sends.filter((s) => s.status === "previewed").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Smartphone className="h-3.5 w-3.5 text-accent" />
          Outbound phone notifications
        </CardTitle>
        <span className="text-[11px] text-muted">
          {sends.length} send{sends.length === 1 ? "" : "s"} · {previewed} previewed · dry-run
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 17 — outbound-only, dry-run. PulseOS notifies on 5 workflow
          events; every send is previewed and audited, <code>delivered</code> is
          always <code>false</code>, and there is no inbound path — no reply, no
          command. Live send needs Parth approval + a fresh Codex review.
        </p>
        {sends.length === 0 ? (
          <p className="text-[11px] text-muted">
            no phone sends recorded — run{" "}
            <code className="text-slate-300">
              npm run phone -- send --event tests-passed --task t --detail &quot;…&quot;
            </code>
          </p>
        ) : (
          <ul className="space-y-2">
            {sends.map((rec) => (
              <SendCard key={rec.id} rec={rec} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
