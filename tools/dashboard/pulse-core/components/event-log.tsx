import { Radio } from "lucide-react";

import type { StreamEvent } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEVEL_COLOR: Record<string, string> = {
  info: "text-slate-300",
  ok: "text-emerald-300",
  warn: "text-amber-300",
  error: "text-rose-300",
};

const SOURCE_COLOR: Record<string, string> = {
  openclaw: "text-sky-300",
  ruflo: "text-violet-300",
  gitnexus: "text-emerald-300",
  octogent: "text-fuchsia-300",
  "local-llm": "text-amber-300",
  pulseos: "text-slate-300",
  "task-queue": "text-accent",
};

interface EventLogProps {
  events: StreamEvent[];
  connected: boolean;
}

/**
 * Read-only live event log — a scrolling view of the real orchestration event
 * bus. Display only; no controls, no actions.
 */
export function EventLog({ events, connected }: EventLogProps) {
  return (
    <aside className="pointer-events-auto absolute right-4 top-[72px] z-10 flex h-[300px] w-[342px] flex-col rounded-xl border border-border bg-panel/90 backdrop-blur">
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-200">
          <Radio className="h-3.5 w-3.5 text-accent" />
          Live Event Log
        </span>
        <span className={cn("text-[10px]", connected ? "text-emerald-300" : "text-rose-300")}>
          {connected ? "live" : "offline"}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-2">
        {events.length === 0 ? (
          <p className="text-[11px] text-muted">
            No events yet — the bus is live; events appear as the systems act.
          </p>
        ) : (
          <div className="space-y-1">
            {events.map((ev) => (
              <div key={ev.id} className="text-[10px] leading-relaxed">
                <span className="font-mono text-muted">
                  {new Date(ev.ts).toLocaleTimeString()}{" "}
                </span>
                <span
                  className={cn(
                    "font-semibold uppercase",
                    SOURCE_COLOR[ev.source ?? ""] ?? "text-slate-400",
                  )}
                >
                  {ev.source ?? "system"}
                </span>
                {ev.kind ? <span className="text-muted"> {ev.kind}</span> : null}
                <span className={cn(LEVEL_COLOR[ev.level ?? "info"] ?? "text-slate-300")}>
                  {" "}
                  {ev.message}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border px-3 py-1.5 text-[9px] text-muted">
        read-only event stream · no actions
      </div>
    </aside>
  );
}
