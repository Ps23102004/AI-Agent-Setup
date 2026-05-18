"use client";

import { Cpu, AlertTriangle, CheckCircle2, Clock, FileQuestion } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deriveInvocationCouncilEvents,
  type InvocationStatus,
  type ModelInvocation,
} from "@/lib/pulse/model-adapter";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Icon + class per invocation status. */
function statusStyle(status: InvocationStatus) {
  switch (status) {
    case "completed":
      return { Icon: CheckCircle2, cls: "text-emerald-400" };
    case "timeout":
      return { Icon: Clock, cls: "text-amber-400" };
    case "error":
      return { Icon: AlertTriangle, cls: "text-rose-400" };
    case "rejected":
      return { Icon: AlertTriangle, cls: "text-rose-400" };
    default:
      return { Icon: FileQuestion, cls: "text-slate-400" };
  }
}

/** One recorded invocation — its facts plus the derived council events. */
function InvocationCard({ inv }: { inv: ModelInvocation }) {
  const { Icon, cls } = statusStyle(inv.status);
  const events = deriveInvocationCouncilEvents(inv);

  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} />
        <span className="text-[11px] font-medium text-slate-100">{inv.rail}</span>
        <span className="font-mono text-[9px] text-muted">{inv.ollamaModel}</span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {inv.status}
        </span>
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(inv.ranAt)}</span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2 pl-5 text-[10px] text-muted">
        <span>{inv.promptChars} prompt chars</span>
        <span>·</span>
        <span>{inv.outputChars} output chars</span>
        <span>·</span>
        <span>{inv.durationMs}ms / {inv.timeoutMs}ms budget</span>
      </div>

      <p className="mt-1 pl-5 text-[10px] text-slate-300">prompt: {inv.promptSummary}</p>

      <ul className="mt-1.5 space-y-1 pl-5">
        {events.map((e) => (
          <li key={e.type} className="flex items-start gap-2 text-[10px]">
            <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/60" />
            <span className="font-mono text-[9px] text-accent">{e.type}</span>
            <span className="text-slate-300">{e.summary}</span>
          </li>
        ))}
      </ul>

      {inv.note.trim().length > 0 && (
        <p className="mt-1.5 ml-5 text-[10px] text-slate-400">note: {inv.note}</p>
      )}
    </li>
  );
}

/**
 * The local-model invocation panel — PulseOS Phase 15.
 *
 * Pure, read-only display. Each row is a `ModelInvocation` — an append-only
 * advisory record of one bounded local Ollama call (timeout, prompt budget,
 * output cap, redaction). PulseOS *displays* invocations; it never calls a
 * model — the manual `pulse-model` CLI is the only invoker, and a model's
 * output is advisory: it never becomes an approval or an action.
 */
export function ModelRuns({ invocations }: { invocations: ModelInvocation[] }) {
  const completed = invocations.filter((i) => i.status === "completed").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5 text-accent" />
          Local model invocations
        </CardTitle>
        <span className="text-[11px] text-muted">
          {invocations.length} invocation{invocations.length === 1 ? "" : "s"} · {completed}{" "}
          completed · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 15 — real local Ollama calls, but bounded: tiny prompt, output
          cap, token cap, timeout, secret redaction. Records are advisory; the
          dashboard calls no model — only the manual <code>pulse-model</code> CLI
          does, and output never becomes an approval or an action.
        </p>
        {invocations.length === 0 ? (
          <p className="text-[11px] text-muted">
            no model invocations recorded — run{" "}
            <code className="text-slate-300">
              npm run model -- invoke --rail qwen --task t --prompt &quot;…&quot;
            </code>
          </p>
        ) : (
          <ul className="space-y-2">
            {invocations.map((inv) => (
              <InvocationCard key={inv.id} inv={inv} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
