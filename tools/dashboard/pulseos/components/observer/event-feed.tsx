"use client";

import { useMemo, useState } from "react";

import { AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PULSE_RAILS, PULSE_SEVERITIES, type PulseEvent, type PulseSeverity } from "@/lib/pulse/schema";
import type { InvalidEvent } from "@/lib/pulse/validate";

const SEV_DOT: Record<PulseSeverity, string> = {
  info: "bg-slate-400",
  warn: "bg-amber-400",
  error: "bg-rose-400",
};

/**
 * The live event feed — the append-only log rendered newest-first, filterable
 * by rail and severity. Invalid events are surfaced explicitly at the top;
 * they are never silently dropped. Read-only — selecting a row does nothing
 * that affects the machine.
 */
export function EventFeed({ events, invalid }: { events: PulseEvent[]; invalid: InvalidEvent[] }) {
  const [rail, setRail] = useState<string>("all");
  const [severity, setSeverity] = useState<string>("all");

  const rows = useMemo(() => {
    return events
      .filter((e) => (rail === "all" ? true : e.rail === rail))
      .filter((e) => (severity === "all" ? true : e.severity === severity))
      .sort((a, b) => b.seq - a.seq);
  }, [events, rail, severity]);

  return (
    <Card className="flex h-full flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Live feed</CardTitle>
        <span className="text-[11px] text-muted">
          {rows.length}/{events.length} events
        </span>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        <div className="flex gap-2">
          <select
            value={rail}
            onChange={(e) => setRail(e.target.value)}
            className="rounded-md border border-border bg-panelhover px-2 py-1 text-[11px] text-slate-200"
            aria-label="Filter by rail"
          >
            <option value="all">all rails</option>
            {PULSE_RAILS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="rounded-md border border-border bg-panelhover px-2 py-1 text-[11px] text-slate-200"
            aria-label="Filter by severity"
          >
            <option value="all">all severities</option>
            {PULSE_SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {invalid.length > 0 && (
          <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-rose-300">
              <AlertTriangle className="h-3.5 w-3.5" />
              {invalid.length} rejected / invalid event{invalid.length > 1 ? "s" : ""}
            </div>
            {invalid.map((iv) => (
              <div key={iv.line} className="mt-1 text-[11px] text-rose-200/80">
                line {iv.line}: {iv.errors.join("; ")}
              </div>
            ))}
          </div>
        )}

        <ol className="min-h-0 flex-1 space-y-1 overflow-y-auto pr-1">
          {rows.map((e) => (
            <li
              key={e.id}
              className="rounded-md border border-border bg-panelhover/40 px-2.5 py-1.5"
            >
              <div className="flex items-center gap-2">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${SEV_DOT[e.severity]}`} />
                <span className="font-mono text-[10px] text-muted">{e.ts.slice(11, 19)}</span>
                <span className="font-mono text-[10px] text-accent">{e.type}</span>
                <span className="ml-auto font-mono text-[10px] text-muted">{e.rail}</span>
              </div>
              <p className="mt-0.5 pl-3.5 text-[11px] text-slate-300">{e.summary}</p>
            </li>
          ))}
          {rows.length === 0 && (
            <li className="px-2.5 py-4 text-center text-[11px] text-muted">
              no events match the filter
            </li>
          )}
        </ol>
      </CardContent>
    </Card>
  );
}
