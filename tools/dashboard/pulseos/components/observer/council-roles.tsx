"use client";

import { Network } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { COUNCIL_RAILS, type CouncilRail } from "@/lib/pulse/council";
import {
  COUNCIL_ROLES,
  railExecutionMode,
  type RailExecutionMode,
} from "@/lib/pulse/council-runtime";

/** The 4 execution lanes, in display order, with a label + colour class. */
const LANES: { mode: RailExecutionMode; label: string; cls: string }[] = [
  { mode: "local-auto", label: "local-auto · invoked", cls: "text-emerald-300 border-emerald-500/30" },
  { mode: "operator-review", label: "operator-review · Claude/Codex", cls: "text-sky-300 border-sky-500/30" },
  { mode: "web-gated", label: "web-gated · no live call", cls: "text-amber-300 border-amber-500/30" },
  { mode: "infra", label: "infra · context", cls: "text-slate-300 border-slate-500/30" },
];

/** One lane — its rails and their roles. */
function Lane({ mode, label, cls }: { mode: RailExecutionMode; label: string; cls: string }) {
  const rails = COUNCIL_RAILS.filter((r) => railExecutionMode(r) === mode);
  return (
    <div className={`rounded-md border bg-panelhover/40 px-2.5 py-2 ${cls}`}>
      <p className="text-[10px] font-semibold uppercase tracking-wide">{label}</p>
      <ul className="mt-1 space-y-0.5">
        {rails.map((rail: CouncilRail) => (
          <li key={rail} className="flex items-baseline gap-2 text-[10px]">
            <span className="font-mono font-medium text-slate-100">{rail}</span>
            <span className="text-muted">{COUNCIL_ROLES[rail]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The AI Council runtime roles panel — PulseOS Phase 16.
 *
 * Pure, read-only display of the 13 council rails grouped by execution lane:
 * `local-auto` (the 4 Ollama rails the executor invokes for real),
 * `operator-review` (Claude / Codex — the operator performs these),
 * `web-gated` (Tier-3 web rails — recorded `pending`, never called), and
 * `infra`. The executor (`pulse-council-run`) produces an in-progress
 * `CouncilRun`; finalizing it needs the operator's Claude + Codex review.
 */
export function CouncilRoles() {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Network className="h-3.5 w-3.5 text-accent" />
          AI Council runtime — roles &amp; lanes
        </CardTitle>
        <span className="text-[11px] text-muted">13 rails · 4 lanes · read-only</span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 16 — the executor walks the routing matrix and invokes the
          local-auto rails for real. Claude and Codex steps are never
          auto-dispatched; web rails are never called. The executor produces an
          in-progress run — finalizing needs the operator&apos;s Claude + Codex
          review.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {LANES.map((lane) => (
            <Lane key={lane.mode} {...lane} />
          ))}
        </div>
        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Run the executor with{" "}
          <code className="text-slate-300">
            npm run council-run -- run --kind coding --task t --title &quot;…&quot;
          </code>
        </p>
      </CardContent>
    </Card>
  );
}
