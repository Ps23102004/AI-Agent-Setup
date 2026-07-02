"use client";

import { useEffect, useState } from "react";

import { Radio } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { StreamEvent, StreamLevel, StreamSource } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEVEL_COLOR: Record<StreamLevel, string> = {
  info: "text-slate-300",
  ok: "text-emerald-300",
  warn: "text-amber-300",
  error: "text-rose-300",
};

const LEVEL_DOT: Record<StreamLevel, string> = {
  info: "bg-slate-400",
  ok: "bg-emerald-400",
  warn: "bg-amber-400",
  error: "bg-rose-400",
};

const SOURCE_COLOR: Record<StreamSource, string> = {
  openclaw: "text-sky-300",
  ruflo: "text-violet-300",
  gitnexus: "text-emerald-300",
  pulseos: "text-slate-400",
};

export function TaskStream() {
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // SSE connection to the real orchestration event bus. Auto-reconnects.
    const es = new EventSource("/api/stream");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as StreamEvent;
        if (data.type !== "event") return;
        setEvents((prev) => [data, ...prev].slice(0, 60));
      } catch {
        // ignore malformed frames
      }
    };
    return () => es.close();
  }, []);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-accent" />
          Orchestration Stream
        </CardTitle>
        <Badge variant={connected ? "online" : "offline"}>
          {connected ? "SSE live" : "disconnected"}
        </Badge>
      </CardHeader>
      <CardContent className="pt-2">
        <p className="mb-2 text-[10px] uppercase tracking-wide text-muted">
          Live events from GitNexus · RuFlo · Hermes (OpenClaw)
        </p>
        <div className="h-64 space-y-1.5 overflow-y-auto pr-1">
          {events.length === 0 ? (
            <p className="text-[11px] text-muted">
              No events yet — the bus is live; events appear as the orchestration systems act.
            </p>
          ) : (
            events.map((ev) => {
              const level = ev.level ?? "info";
              const source = ev.source ?? "pulseos";
              return (
                <div key={ev.id} className="flex items-start gap-2 text-[11px]">
                  <span
                    className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", LEVEL_DOT[level])}
                  />
                  <span className="shrink-0 font-mono text-muted">
                    {new Date(ev.ts).toLocaleTimeString()}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-[10px] font-semibold uppercase tracking-wide",
                      SOURCE_COLOR[source],
                    )}
                  >
                    {source}
                  </span>
                  {ev.kind ? <span className="shrink-0 text-muted">{ev.kind}</span> : null}
                  <span className={cn("min-w-0", LEVEL_COLOR[level])}>{ev.message}</span>
                </div>
              );
            })
          )}
        </div>
      </CardContent>
    </Card>
  );
}
