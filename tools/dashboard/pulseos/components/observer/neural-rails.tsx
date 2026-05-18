"use client";

import { BrainCircuit, Cpu } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MODEL_REGISTRY, ADAPTER_RAILS } from "@/lib/pulse/model-adapter";
import {
  deriveTentacleActivity,
  summarizeTentacles,
  type NeuralCounts,
  type TentacleState,
} from "@/lib/pulse/neural-ui";
import type { OctogentState } from "@/lib/pulse/octogent";

/** One tentacle node — capability badge + live activity. */
function TentacleNode({ state }: { state: TentacleState }) {
  const { tentacle, activity, live } = state;
  const real = tentacle.capability === "real";
  return (
    <li
      className={`rounded-md border px-2.5 py-2 ${
        live
          ? "border-accent/40 bg-accent/10"
          : "border-border bg-panelhover/30"
      }`}
    >
      <div className="flex items-center gap-1.5">
        <span
          className={`h-2 w-2 shrink-0 rounded-full ${
            live ? "bg-emerald-400 animate-pulse" : "bg-slate-600"
          }`}
        />
        <span className="text-[11px] font-semibold text-slate-100">{tentacle.label}</span>
        <span
          className={`ml-auto rounded-full border px-1.5 text-[9px] font-medium ${
            real
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-amber-500/30 bg-amber-500/10 text-amber-300"
          }`}
        >
          {real ? "real" : "simulated"}
        </span>
      </div>
      <p className="mt-1 text-[10px] text-muted">{tentacle.description}</p>
      <div className="mt-1 flex items-center gap-2 text-[9px] text-muted">
        <span className="font-mono text-accent">{tentacle.councilRail}</span>
        <span>·</span>
        <span>{real ? `${activity} record${activity === 1 ? "" : "s"}` : "no live capability"}</span>
      </div>
    </li>
  );
}

/**
 * The neural-UI rails panel — PulseOS Phase 20.
 *
 * The upgraded canvas: the 8 tentacles as live nodes, the 4 local model rails,
 * and the Octogent handoff. Each tentacle is marked `real` (backed by the
 * Phase 15–19 capabilities) or `simulated` (gated / not yet built) — the badge
 * is the honest `capability` field, never a guess. A live tentacle pulses.
 *
 * It is a commandless observatory: there is no run button, no dispatch — it
 * renders derived state only.
 */
export function NeuralRails({
  counts,
  octogent,
}: {
  counts: NeuralCounts;
  octogent: OctogentState;
}) {
  const states = deriveTentacleActivity(counts);
  const summary = summarizeTentacles(states);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <BrainCircuit className="h-3.5 w-3.5 text-accent" />
          Neural UI — agent rails &amp; tentacles
        </CardTitle>
        <span className="text-[11px] text-muted">
          {summary.total} tentacles · {summary.real} real · {summary.simulated} simulated ·{" "}
          {summary.live} live
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 20 — the canvas as a neural graph. Each tentacle is marked{" "}
          <span className="text-emerald-300">real</span> (a live Phase 15–19
          capability) or <span className="text-amber-300">simulated</span>{" "}
          (gated / not yet built). A live tentacle pulses. Commandless — there is
          no run button anywhere on this dashboard.
        </p>

        <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
          {states.map((state) => (
            <TentacleNode key={state.tentacle.id} state={state} />
          ))}
        </ul>

        <div className="rounded-md border border-border bg-panelhover/30 px-2.5 py-2">
          <p className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-200">
            <Cpu className="h-3 w-3 text-accent" />
            model rails — {ADAPTER_RAILS.length} local models (real)
          </p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {ADAPTER_RAILS.map((rail) => (
              <li
                key={rail}
                className="rounded border border-emerald-500/25 bg-emerald-500/5 px-1.5 py-0.5 text-[9px]"
              >
                <span className="font-mono font-medium text-slate-100">{rail}</span>
                <span className="ml-1 text-muted">{MODEL_REGISTRY[rail].ollamaModel}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          className={`rounded-md border px-2.5 py-2 text-[10px] ${
            octogent.dataSource === "real"
              ? "border-emerald-500/25 bg-emerald-500/5 text-emerald-200/90"
              : "border-amber-500/25 bg-amber-500/5 text-amber-200/90"
          }`}
        >
          <span className="font-semibold">Octogent tentacles:</span>{" "}
          {octogent.dataSource === "real"
            ? `${octogent.terminals.length} real terminal(s), ${octogent.runningCount} running — read live from ${octogent.apiUrl}`
            : `unreachable — ${octogent.apiUrl} did not answer; nothing faked`}
        </div>
      </CardContent>
    </Card>
  );
}
