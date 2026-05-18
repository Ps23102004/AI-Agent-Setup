"use client";

import { BellOff, Lock, MailWarning } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  NOTIFICATION_READINESS,
  formatNotificationLine,
  type NotificationRecord,
} from "@/lib/pulse/notify";

/** Compact `HH:MM:SS` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 19 ? ts.slice(11, 19) : ts;
}

/** One dry-run notification — the summary PulseOS WOULD send (it sends nothing). */
function NotificationRow({ note }: { note: NotificationRecord }) {
  const attention = note.priority === "attention";
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
            attention ? "bg-rose-400" : "bg-slate-400"
          }`}
        />
        <span className="font-mono text-[10px] text-muted">{fmtTime(note.ts)}</span>
        <span className="font-mono text-[10px] text-accent">{note.kind}</span>
        <span className="ml-auto rounded-full border border-sky-500/30 bg-sky-500/10 px-1.5 text-[9px] font-medium text-sky-300">
          dry-run
        </span>
      </div>
      <p className="mt-0.5 pl-3.5 font-mono text-[10px] text-slate-300">
        {formatNotificationLine(note)}
      </p>
    </li>
  );
}

/**
 * The notification-readiness panel — PulseOS Phase 9.
 *
 * Pure display. It shows three honest facts:
 *  1. the notification layer is **notification-only** — channel `mock`, send
 *     disabled, inbound disabled (PulseOS never receives commands);
 *  2. the gates that must ALL clear before a real outbound send is even
 *     considered — every one unmet by design, starting with Parth approval;
 *  3. a **dry-run preview** of the notification summaries PulseOS *would* send
 *     for the checkpoints in the current event log.
 *
 * There is no send button, no test-send control, and no inbound field. The
 * panel reads the existing `/api/observer` payload — no new route, no write
 * path. Real outbound send is Parth-gated (docs/ai-os/pulseos/20-phase-9-...md).
 */
export function NotificationReadiness({
  notifications,
}: {
  notifications: NotificationRecord[];
}) {
  const readiness = NOTIFICATION_READINESS;
  const attention = notifications.filter((n) => n.priority === "attention").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <BellOff className="h-3.5 w-3.5 text-accent" />
          Notification readiness
        </CardTitle>
        <span className="text-[11px] text-muted">
          channel: {readiness.channel} · send: off · inbound: none
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-1.5 rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5">
          <MailWarning className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
          <p className="text-[10px] text-sky-200/90">{readiness.summary}</p>
        </div>

        {/* Gates — all unmet by design. */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[11px] font-medium text-muted">
            <Lock className="h-3 w-3" />
            Gates before a real outbound send
          </p>
          <ul className="space-y-1">
            {readiness.gates.map((gate) => (
              <li
                key={gate.label}
                className="flex items-start gap-1.5 text-[10px] text-slate-400"
              >
                <span className="mt-0.5 font-mono text-rose-400/80" aria-hidden>
                  ✗
                </span>
                <span>
                  <span className="text-slate-300">{gate.label}</span>
                  <span className="text-muted"> — {gate.note}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Dry-run preview — what PulseOS would send. It sends nothing. */}
        <div>
          <p className="mb-1 text-[11px] font-medium text-muted">
            Dry-run preview — {notifications.length} notification
            {notifications.length === 1 ? "" : "s"}
            {attention > 0 && <span className="text-rose-300/80"> · {attention} attention</span>}
          </p>
          {notifications.length === 0 ? (
            <p className="text-[11px] text-muted">
              no checkpoints in the event log — nothing would be sent
            </p>
          ) : (
            <ul className="space-y-1">
              {notifications.map((n) => (
                <NotificationRow key={n.id} note={n} />
              ))}
            </ul>
          )}
        </div>

        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 9 notification-only. PulseOS *describes* these
          summaries; it never sends one, and never receives a command or reply.
          Run <code className="text-slate-300">npm run notify</code> for the same
          dry-run on the command line.
        </p>
      </CardContent>
    </Card>
  );
}
