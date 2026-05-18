"use client";

import { Globe, AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { flagUrlConcern, type BrowserPlan, type PlanRisk } from "@/lib/pulse/browser-plan";

/** Colour class for a plan's risk level. */
function riskClass(risk: PlanRisk): string {
  switch (risk) {
    case "high":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
    case "medium":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    default:
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
  }
}

/** One recorded browser plan. */
function PlanCard({ plan }: { plan: BrowserPlan }) {
  const concern = flagUrlConcern(plan.targetUrl);
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <Globe className="h-3.5 w-3.5 shrink-0 text-accent" />
        <span className="font-mono text-[11px] font-medium text-slate-100">
          {plan.proposedAction}
        </span>
        <span className={`rounded-full border px-1.5 text-[9px] font-medium ${riskClass(plan.risk)}`}>
          risk: {plan.risk}
        </span>
        <span className="rounded-full border border-slate-500/30 bg-slate-500/10 px-1.5 text-[9px] font-medium text-slate-300">
          {plan.approvalStatus}
        </span>
      </div>
      <p className="mt-1 pl-5 text-[10px] text-slate-300">{plan.intent}</p>
      <p className="mt-0.5 pl-5 font-mono text-[9px] text-accent break-all">{plan.targetUrl}</p>
      <p className="mt-0.5 pl-5 text-[10px] text-muted">{plan.rationale}</p>
      {concern.sensitive && (
        <p className="mt-1 ml-5 flex items-center gap-1 rounded border border-amber-500/20 bg-amber-500/5 px-2 py-1 text-[10px] text-amber-200/80">
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {concern.note}
        </p>
      )}
    </li>
  );
}

/**
 * The browser-planning panel — PulseOS Phase 21.
 *
 * Pure, read-only display. Each row is a `BrowserPlan` — a proposal to do ONE
 * read-only browser action. PulseOS records and displays plans; it opens no
 * browser, drives no Autobrowse, and executes nothing. Every plan proposes a
 * read-only action only — login / submit / purchase are not plannable.
 */
export function BrowserPlans({ plans }: { plans: BrowserPlan[] }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Globe className="h-3.5 w-3.5 text-accent" />
          Browser plans
        </CardTitle>
        <span className="text-[11px] text-muted">
          {plans.length} plan{plans.length === 1 ? "" : "s"} · planning only · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 21 — planning only. PulseOS records a single read-only browser
          action per plan (navigate / read-page / screenshot / extract-text) and
          displays it. It opens no browser and executes nothing. Login, submit,
          purchase, and form-fill actions are not plannable. Autobrowse stays
          human-gated.
        </p>
        {plans.length === 0 ? (
          <p className="text-[11px] text-muted">
            no browser plans recorded — run{" "}
            <code className="text-slate-300">
              npm run browser-plan -- record --task t --intent &quot;…&quot; --url https://… --action
              read-page
            </code>
          </p>
        ) : (
          <ul className="space-y-2">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
