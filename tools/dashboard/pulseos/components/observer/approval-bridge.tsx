"use client";

import { KeyRound, ShieldCheck, ShieldAlert, Clock } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  grantStatus,
  verifyGrantChain,
  type ApprovalGrant,
} from "@/lib/pulse/approval-bridge";

/** Compact `YYYY-MM-DD HH:MM` from an ISO timestamp. */
function fmt(ts: string): string {
  return ts.length >= 16 ? `${ts.slice(0, 10)} ${ts.slice(11, 16)}` : ts;
}

/** One grant — its governance metadata + integrity facts. */
function GrantCard({ grant, now }: { grant: ApprovalGrant; now: string }) {
  const status = grantStatus(grant, now);
  const expired = status === "expired";
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        {expired ? (
          <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        ) : (
          <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        )}
        <span className="font-mono text-[11px] font-medium text-slate-100">
          {grant.requestedAction}
        </span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {grant.scope}
        </span>
        <span className="rounded-full border border-slate-500/30 bg-slate-500/10 px-1.5 text-[9px] font-medium text-slate-300">
          risk: {grant.risk}
        </span>
        <span
          className={`rounded-full border px-1.5 text-[9px] font-medium ${
            expired
              ? "border-slate-500/30 bg-slate-500/10 text-slate-400"
              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
          }`}
        >
          {status}
        </span>
      </div>
      <div className="mt-1 grid gap-x-3 gap-y-0.5 pl-5 text-[10px] text-muted sm:grid-cols-2">
        <span>target: <span className="text-slate-300">{grant.target}</span></span>
        <span>operator: <span className="text-slate-300">{grant.operator}</span></span>
        <span>approval: {grant.approvalId}</span>
        <span>expires: {fmt(grant.expiresAt)}</span>
      </div>
      <p className="mt-1 pl-5 font-mono text-[9px] text-muted">
        hash {grant.contentHash.slice(0, 16)}… · prev {grant.prevHash.slice(0, 12)}…
      </p>
    </li>
  );
}

/**
 * The approval-bridge panel — PulseOS Phase 18.
 *
 * Pure, read-only display. Each row is an `ApprovalGrant` — a hardened
 * governance record: operator identity, scope, expiry, risk, target, and a
 * tamper-evident hash chain. The panel verifies the chain on render — editing
 * any past grant breaks it. A grant records authority; it never executes or
 * releases anything — the action gateway does not read grants.
 */
export function ApprovalBridge({ grants }: { grants: ApprovalGrant[] }) {
  const now = new Date().toISOString();
  const chain = verifyGrantChain(grants);

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <KeyRound className="h-3.5 w-3.5 text-accent" />
          Approval bridge — grant ledger
        </CardTitle>
        <span className="text-[11px] text-muted">
          {grants.length} grant{grants.length === 1 ? "" : "s"} · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <div
          className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[10px] ${
            chain.intact
              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-200/90"
              : "border-rose-500/30 bg-rose-500/10 text-rose-200"
          }`}
        >
          {chain.intact ? (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>hash chain: {chain.detail}</span>
        </div>
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 18 — a grant hardens an approval with identity, scope, expiry,
          target, and a tamper-evident hash chain. A grant <strong>records</strong>{" "}
          authority — it never executes or releases anything. The action gateway
          does not read grants; approval alone never runs work.
        </p>
        {grants.length === 0 ? (
          <p className="text-[11px] text-muted">
            no grants recorded — run{" "}
            <code className="text-slate-300">
              npm run grant -- grant --approval a --task t --action emit_event --target &quot;…&quot;
            </code>
          </p>
        ) : (
          <ul className="space-y-2">
            {grants.map((grant) => (
              <GrantCard key={grant.id} grant={grant} now={now} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
