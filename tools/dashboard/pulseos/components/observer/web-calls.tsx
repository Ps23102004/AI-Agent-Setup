"use client";

import { AlertTriangle, CheckCircle2, Clock, Globe, TestTube2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  deriveWebCallCouncilEvents,
  type WebCallStatus,
  type WebCallSummary,
  type WebProviderCall,
} from "@/lib/pulse/web-provider";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Icon + class per web-call status. */
function statusStyle(status: WebCallStatus) {
  switch (status) {
    case "completed":
      return { Icon: CheckCircle2, cls: "text-emerald-400" };
    case "timeout":
      return { Icon: Clock, cls: "text-amber-400" };
    case "error":
    case "rejected":
      return { Icon: AlertTriangle, cls: "text-rose-400" };
    default:
      return { Icon: TestTube2, cls: "text-slate-400" };
  }
}

/** One recorded web call — its facts plus the derived advisory council events. */
function WebCallCard({ call }: { call: WebProviderCall }) {
  const { Icon, cls } = statusStyle(call.status);
  const events = deriveWebCallCouncilEvents(call);
  const live = call.mode === "live";

  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} />
        <span className="text-[11px] font-medium text-slate-100">{call.provider}</span>
        <span className="font-mono text-[9px] text-muted">{call.model}</span>
        <span
          className={`rounded-full border px-1.5 text-[9px] font-medium ${
            live
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-slate-500/30 bg-slate-500/10 text-slate-400"
          }`}
        >
          {live ? "real · live" : "mock"}
        </span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {call.status}
        </span>
        <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 text-[9px] font-medium text-amber-300">
          advisory
        </span>
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(call.ranAt)}</span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-2 pl-5 text-[10px] text-muted">
        <span>{call.promptChars} prompt chars</span>
        <span>·</span>
        <span>{call.outputChars} output chars</span>
        <span>·</span>
        <span>{call.durationMs}ms / {call.timeoutMs}ms budget</span>
        <span>·</span>
        <span>≤{call.maxOutputTokens} tokens</span>
      </div>

      <p className="mt-1 pl-5 text-[10px] text-slate-300">prompt: {call.promptSummary}</p>
      <p className="mt-0.5 pl-5 text-[10px] text-emerald-200/80">cost: {call.costNote}</p>

      <ul className="mt-1.5 space-y-1 pl-5">
        {events.map((e) => (
          <li key={e.type} className="flex items-start gap-2 text-[10px]">
            <span className="mt-[3px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent/60" />
            <span className="font-mono text-[9px] text-accent">{e.type}</span>
            <span className="text-slate-300">{e.summary}</span>
          </li>
        ))}
      </ul>

      {call.note.trim().length > 0 && (
        <p className="mt-1.5 ml-5 text-[10px] text-slate-400">note: {call.note}</p>
      )}
    </li>
  );
}

/**
 * The web-provider call panel — PulseOS Phase 25.
 *
 * Pure, read-only display. Each row is a `WebProviderCall` — one bounded web
 * call recorded by the manual `pulse-web` CLI. A `live` call is one real
 * request to OpenAI (the one provider with a live path); a `mock` call is a
 * deterministic record built without a network request.
 *
 * Every call is marked `real · live` or `mock`, and `advisory` — a web
 * response is a council event, never an approval and never an action. The
 * dashboard makes no web call; only the operator-invoked CLI does.
 */
export function WebCalls({
  calls,
  summary,
}: {
  calls: WebProviderCall[];
  summary: WebCallSummary;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 text-accent" />
          Web provider calls
        </CardTitle>
        <span className="text-[11px] text-muted">
          {summary.total} call{summary.total === 1 ? "" : "s"} · {summary.live} live · {summary.mock}{" "}
          mock · ~${summary.totalEstimatedCostUsd.toFixed(6)} · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 25 — one bounded live web-provider path. Default is{" "}
          <span className="text-slate-300">mock</span> (no network, no key, no
          cost); <code>--live</code> makes ONE real OpenAI request on a tiny,
          low-cost model. Every call is bounded — tiny prompt, output cap, token
          cap, timeout, secret redaction — and{" "}
          <span className="text-amber-300">advisory</span>: the response is a
          council event, never an approval or an action. The dashboard makes no
          web call; only the manual <code>pulse-web</code> CLI does.
        </p>
        {calls.length === 0 ? (
          <p className="text-[11px] text-muted">
            no web calls recorded — run{" "}
            <code className="text-slate-300">
              npm run web -- call --provider openai --task t --prompt &quot;…&quot;
            </code>{" "}
            (add <code>--live</code> for one real request)
          </p>
        ) : (
          <ul className="space-y-2">
            {calls.map((call) => (
              <WebCallCard key={call.id} call={call} />
            ))}
          </ul>
        )}
        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 25 bounded web-provider call. No multi-provider
          fan-out, no retries, no streaming. A response never becomes an approval
          or an action — Claude + Codex review stays the trust boundary.
        </p>
      </CardContent>
    </Card>
  );
}
