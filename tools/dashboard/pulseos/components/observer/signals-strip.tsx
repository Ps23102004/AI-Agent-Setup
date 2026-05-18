"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { InfraSignal, InfraSignalStatus } from "@/lib/pulse/schema";

const DOT: Record<InfraSignalStatus, string> = {
  ok: "bg-emerald-400",
  warn: "bg-amber-400",
  down: "bg-rose-400",
  unknown: "bg-slate-500",
};

/**
 * The infrastructure-signals strip — read-only tool/host status from one-shot
 * probes (GitNexus index, RuFlo daemon, OpenClaw gateway, Codex/Claude/Ollama).
 *
 * These are NOT PulseOS events: they have no task identity and are kept
 * visibly separate from the event feed. The strip is display-only — no
 * buttons, no actions.
 */
export function SignalsStrip({ signals }: { signals: InfraSignal[] }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Infrastructure signals</CardTitle>
        <span className="text-[11px] text-muted">
          read-only one-shot probes · tool/host status, not PulseOS events
        </span>
      </CardHeader>
      <CardContent>
        {signals.length === 0 ? (
          <p className="text-[11px] text-muted">
            no signals — fixture mode (signals are collected only in live mode)
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {signals.map((s) => (
              <div
                key={s.id}
                className="flex items-start gap-2 rounded-md border border-border bg-panelhover/40 px-2.5 py-1.5"
              >
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${DOT[s.status]}`} />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-200">{s.label}</div>
                  <div className="text-[10px] text-muted">{s.detail}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
