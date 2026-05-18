"use client";

import { Boxes, Wifi, WifiOff } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { summarizeOctogent, type OctogentState } from "@/lib/pulse/octogent";

/** One Octogent terminal row. */
function TerminalRow({
  t,
}: {
  t: OctogentState["terminals"][number];
}) {
  const running = t.lifecycleState === "running";
  return (
    <li className="flex flex-wrap items-center gap-2 rounded border border-border bg-panelhover/30 px-2 py-1 text-[10px]">
      <span className="font-mono font-medium text-slate-100">{t.terminalId}</span>
      <span
        className={`rounded-full border px-1.5 text-[9px] font-medium ${
          running
            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
            : "border-slate-500/30 bg-slate-500/10 text-slate-400"
        }`}
      >
        {t.lifecycleState}
      </span>
      <span className="text-muted">{t.tentacleName}</span>
      <span className="ml-auto text-muted">{t.workspaceMode}</span>
    </li>
  );
}

/**
 * The Octogent integration panel — PulseOS Phase 20.
 *
 * Pure, read-only display of one read-only probe of the already-running local
 * Octogent API. The Octogent URLs are shown verbatim. When the API does not
 * answer, the panel says so plainly — Octogent state is never faked, and there
 * is no fixture fallback. PulseOS reads Octogent; it never starts it, writes a
 * terminal, or opens a command channel.
 */
export function OctogentPanel({ octogent }: { octogent: OctogentState }) {
  const real = octogent.dataSource === "real";

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Boxes className="h-3.5 w-3.5 text-accent" />
          Octogent — orchestration surface
        </CardTitle>
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-1.5 text-[9px] font-medium ${
            real
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-300"
          }`}
        >
          {real ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
          {real ? "real — API reachable" : "unreachable"}
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="grid gap-1 text-[10px] sm:grid-cols-2">
          <a
            href={octogent.webUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded border border-border bg-panelhover/30 px-2 py-1 text-accent hover:underline"
          >
            web UI · {octogent.webUrl}
          </a>
          <span className="rounded border border-border bg-panelhover/30 px-2 py-1 font-mono text-muted">
            API · {octogent.apiUrl}
          </span>
        </div>
        <p
          className={`rounded-md border px-2.5 py-1.5 text-[10px] ${
            real
              ? "border-sky-500/25 bg-sky-500/10 text-sky-200/90"
              : "border-amber-500/25 bg-amber-500/10 text-amber-200/90"
          }`}
        >
          {summarizeOctogent(octogent)}
        </p>
        {real && octogent.terminals.length > 0 && (
          <div>
            <p className="mb-1 text-[10px] text-muted">
              {octogent.terminals.length} terminal(s) · {octogent.runningCount} running ·{" "}
              {octogent.tentacleCount} tentacle(s)
            </p>
            <ul className="space-y-1">
              {octogent.terminals.map((t) => (
                <TerminalRow key={t.terminalId} t={t} />
              ))}
            </ul>
          </div>
        )}
        {!real && (
          <p className="text-[10px] text-muted">
            Octogent is a separate local app — start it, then PulseOS will read
            its live state here. PulseOS only reads; it never starts Octogent.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
