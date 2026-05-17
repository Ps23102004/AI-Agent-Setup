"use client";

import { useEffect, useState } from "react";

import { Radio } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { TaskEvent, TaskLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

const LEVEL_COLOR: Record<TaskLevel, string> = {
  info: "text-slate-300",
  ok: "text-emerald-300",
  warn: "text-amber-300",
  error: "text-rose-300",
};

const LEVEL_DOT: Record<TaskLevel, string> = {
  info: "bg-slate-400",
  ok: "bg-emerald-400",
  warn: "bg-amber-400",
  error: "bg-rose-400",
};

export function TaskStream() {
  const [events, setEvents] = useState<TaskEvent[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    // SSE connection to /api/stream. EventSource auto-reconnects on drop.
    const es = new EventSource("/api/stream");
    es.onopen = () => setConnected(true);
    es.onerror = () => setConnected(false);
    es.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data) as TaskEvent;
        if (data.type !== "task") return;
        setEvents((prev) => [data, ...prev].slice(0, 40));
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
          Task Stream
        </CardTitle>
        <Badge variant={connected ? "online" : "offline"}>
          {connected ? "SSE live" : "disconnected"}
        </Badge>
      </CardHeader>
      <CardContent className="pt-2">
        <p className="mb-2 text-[10px] uppercase tracking-wide text-amber-300/80">
          Demo feed — wire to RuFlo / orchestration log
        </p>
        <div className="h-64 space-y-1.5 overflow-y-auto pr-1">
          {events.length === 0 ? (
            <p className="text-[11px] text-muted">Waiting for events…</p>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="flex items-start gap-2 text-[11px]">
                <span
                  className={cn(
                    "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                    LEVEL_DOT[ev.level ?? "info"],
                  )}
                />
                <span className="shrink-0 font-mono text-muted">
                  {new Date(ev.ts).toLocaleTimeString()}
                </span>
                <span className="shrink-0 font-medium text-slate-200">{ev.agent}</span>
                <span className={cn("min-w-0", LEVEL_COLOR[ev.level ?? "info"])}>{ev.message}</span>
              </div>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
