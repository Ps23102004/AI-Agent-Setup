"use client";

import { FlaskConical, Lightbulb } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { PulseEvent } from "@/lib/pulse/schema";

/** Compact `HH:MM:SS` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 19 ? ts.slice(11, 19) : ts;
}

/** Rail dot colour — research vs. local-llm. */
const RAIL_DOT: Record<string, string> = {
  research: "bg-violet-400",
  "local-llm": "bg-sky-400",
};

/** One advisory event — research or local-LLM output, tagged as advisory. */
function AdvisoryRow({ event }: { event: PulseEvent }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-1.5">
      <div className="flex items-center gap-2">
        <span
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${RAIL_DOT[event.rail] ?? "bg-slate-400"}`}
        />
        <span className="font-mono text-[10px] text-muted">{fmtTime(event.ts)}</span>
        <span className="font-mono text-[10px] text-accent">{event.type}</span>
        <span className="ml-auto rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 text-[9px] font-medium text-amber-300">
          advisory
        </span>
        <span className="font-mono text-[10px] text-muted">{event.rail}</span>
      </div>
      <p className="mt-0.5 pl-3.5 text-[11px] text-slate-300">{event.summary}</p>
    </li>
  );
}

/**
 * The advisory feed — events on the `research` and `local-llm` rails.
 *
 * Pure display. These events are advisory only: not a verified fact, not an
 * approval, never authority to act. PulseOS shows them when the operator
 * manually emits them — it never calls a research provider (ChatGPT/Gemini/
 * Grok) or a local model (Ollama). Every row is tagged `advisory` so a
 * research finding or a local-LLM draft can never be mistaken for fact.
 */
export function AdvisoryFeed({ events }: { events: PulseEvent[] }) {
  const research = events.filter((e) => e.rail === "research").length;
  const localLlm = events.filter((e) => e.rail === "local-llm").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <FlaskConical className="h-3.5 w-3.5 text-accent" />
          Advisory feed
        </CardTitle>
        <span className="text-[11px] text-muted">
          {research} research · {localLlm} local-llm
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-start gap-1.5 rounded-md border border-amber-500/25 bg-amber-500/10 px-2.5 py-1.5">
          <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
          <p className="text-[10px] text-amber-200/90">
            Advisory only — research and local-LLM output. Not a verified fact, not an
            approval, never authority to act. PulseOS displays these when the operator
            manually emits them; it never calls a research provider or a local model.
          </p>
        </div>

        {events.length === 0 ? (
          <p className="text-[11px] text-muted">
            no advisory events — the research and local-llm rails carry advisory-only
            events when the operator manually emits them
          </p>
        ) : (
          <ul className="space-y-1">
            {events.map((e) => (
              <AdvisoryRow key={e.id} event={e} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
