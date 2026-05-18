"use client";

import type { ReactNode } from "react";

import { CheckCircle2, Circle, CircleDot, OctagonX } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Strand, StrandStepState } from "@/lib/pulse/schema";

const ICON: Record<StrandStepState, { node: ReactNode; text: string }> = {
  done: { node: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />, text: "text-slate-400" },
  current: { node: <CircleDot className="h-3.5 w-3.5 text-accent" />, text: "text-slate-100 font-medium" },
  pending: { node: <Circle className="h-3.5 w-3.5 text-slate-600" />, text: "text-muted" },
  blocked: { node: <OctagonX className="h-3.5 w-3.5 text-rose-400" />, text: "text-rose-300" },
};

/**
 * The strand checklist for the active task. A strand is a reusable workflow
 * shown as a checklist — there is no "run strand" button and no executable
 * step binding (Codex review §4). Step state is derived from the event log.
 */
export function StrandChecklist({
  strand,
  states,
}: {
  strand: Strand;
  states: StrandStepState[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Strand — {strand.name}</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="space-y-2">
          {strand.steps.map((step, i) => {
            const state = states[i] ?? "pending";
            const icon = ICON[state];
            return (
              <li key={`${step.rail}-${i}`} className="flex items-start gap-2">
                <span className="mt-0.5">{icon.node}</span>
                <span className={`text-[11px] ${icon.text}`}>
                  <span className="font-mono text-[10px] text-muted">{step.rail}</span> · {step.action}
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 border-t border-border pt-2 text-[10px] text-muted">
          Checklist only — steps are not executable. One-click strands are Phase-6-gated.
        </p>
      </CardContent>
    </Card>
  );
}
