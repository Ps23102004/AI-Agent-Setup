"use client";

import { Terminal, ShieldX, CheckCircle2, XCircle, Eye, Ban } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CONTROLLED_ACTIONS,
  CONTROLLED_ACTION_IDS,
  type ControlStatus,
  type ControlledActionResult,
} from "@/lib/pulse/controlled-actions";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Icon + class per control status. */
function statusStyle(status: ControlStatus) {
  switch (status) {
    case "completed":
      return { Icon: CheckCircle2, cls: "text-emerald-400" };
    case "dry-run":
      return { Icon: Eye, cls: "text-slate-400" };
    case "blocked":
      return { Icon: Ban, cls: "text-rose-400" };
    case "killed":
      return { Icon: ShieldX, cls: "text-rose-400" };
    default:
      return { Icon: XCircle, cls: "text-amber-400" };
  }
}

/** One recorded controlled-action attempt. */
function ResultRow({ result }: { result: ControlledActionResult }) {
  const { Icon, cls } = statusStyle(result.status);
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Icon className={`h-3.5 w-3.5 shrink-0 ${cls}`} />
        <span className="font-mono text-[11px] font-medium text-slate-100">{result.actionId}</span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {result.status}
        </span>
        {result.exitCode !== null && (
          <span className="text-[9px] text-muted">exit {result.exitCode}</span>
        )}
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(result.ranAt)}</span>
      </div>
      <p className="mt-1 pl-5 font-mono text-[9px] text-muted">{result.commandLine}</p>
      <p className="mt-0.5 pl-5 text-[10px] text-slate-300">{result.detail}</p>
      {result.grantId && (
        <p className="mt-0.5 pl-5 text-[10px] text-muted">grant: {result.grantId}</p>
      )}
    </li>
  );
}

/**
 * The controlled-actions panel — PulseOS Phase 19.
 *
 * Pure, read-only display: the 5-action allowlist, the kill-switch state, and
 * the `ControlledActionResult` audit log. The dashboard runs nothing — only the
 * operator-invoked `pulse-control` CLI does, allowlist-only, with no shell, and
 * a real run needs `--execute` + an active approval grant + the kill switch
 * clear.
 */
export function ControlledActions({
  results,
  killSwitchEngaged,
}: {
  results: ControlledActionResult[];
  killSwitchEngaged: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Terminal className="h-3.5 w-3.5 text-accent" />
          Controlled actions
        </CardTitle>
        <span className="text-[11px] text-muted">
          {CONTROLLED_ACTION_IDS.length}-action allowlist · {results.length} run
          {results.length === 1 ? "" : "s"} · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] ${
            killSwitchEngaged
              ? "border-rose-500/30 bg-rose-500/10 text-rose-200"
              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-200/90"
          }`}
        >
          <ShieldX className="h-3.5 w-3.5 shrink-0" />
          <span>
            kill switch:{" "}
            {killSwitchEngaged
              ? "ENGAGED — all controlled actions are blocked"
              : "clear — actions still gated by allowlist + approval"}
          </span>
        </div>
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 19 — the first real controlled actions, all non-destructive. No
          arbitrary shell: a fixed <code>argv</code> from the allowlist only. A
          real run needs <code>--execute</code> + an active approval grant + the
          kill switch clear. Every attempt is audited.
        </p>
        <ul className="grid gap-1 sm:grid-cols-2">
          {CONTROLLED_ACTION_IDS.map((id) => (
            <li
              key={id}
              className="rounded border border-border bg-panelhover/30 px-2 py-1 text-[10px]"
            >
              <span className="font-mono font-medium text-slate-100">{id}</span>
              <span className="ml-1.5 font-mono text-muted">
                {CONTROLLED_ACTIONS[id].command} {CONTROLLED_ACTIONS[id].args.join(" ")}
              </span>
            </li>
          ))}
        </ul>
        {results.length === 0 ? (
          <p className="text-[11px] text-muted">
            no controlled actions run — try{" "}
            <code className="text-slate-300">npm run control -- run --action git-status</code>{" "}
            (dry-run)
          </p>
        ) : (
          <ul className="space-y-2">
            {results.map((result) => (
              <ResultRow key={result.id} result={result} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
