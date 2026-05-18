"use client";

import { Database, FileText, Users, MessageSquareWarning } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MemorySummary } from "@/lib/pulse/memory";

/** One source-count tile. */
function SourceTile({
  Icon,
  label,
  count,
  hint,
}: {
  Icon: typeof FileText;
  label: string;
  count: number;
  hint: string;
}) {
  return (
    <div className="rounded-md border border-border bg-panelhover/30 px-2.5 py-2">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-200">
        <Icon className="h-3 w-3 text-accent" />
        {label}
      </p>
      <p className="mt-0.5 text-lg font-semibold text-slate-100">{count}</p>
      <p className="text-[9px] text-muted">{hint}</p>
    </div>
  );
}

/**
 * The memory-intelligence panel — PulseOS Phase 22.
 *
 * Pure, read-only display of the memory-index summary: how many chunks are
 * indexed from the repo-local docs, the council runs, and the model feedback,
 * and how many carry a `nomic-embed-text` embedding. The index is built by the
 * manual `pulse-memory` CLI over repo-local sources only — no private vault,
 * no secrets. Retrieval is cited and advisory; PulseOS writes no note back.
 */
export function MemoryPanel({ summary }: { summary: MemorySummary }) {
  const embedPct = summary.total > 0 ? Math.round((summary.embedded / summary.total) * 100) : 0;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Database className="h-3.5 w-3.5 text-accent" />
          Memory intelligence
        </CardTitle>
        <span className="text-[11px] text-muted">
          {summary.total} item{summary.total === 1 ? "" : "s"} · {embedPct}% embedded · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 22 — a retrieval index over PulseOS&apos;s own repo-local
          knowledge: the architecture docs, the council runs, and the model
          feedback. Queries are embedded with the local{" "}
          <code>nomic-embed-text</code> rail. No private vault is read, no secret
          is indexed, and retrieval output is cited and applied manually.
        </p>
        {summary.total === 0 ? (
          <p className="text-[11px] text-muted">
            no memory index — run{" "}
            <code className="text-slate-300">npm run memory -- index</code>, then{" "}
            <code className="text-slate-300">npm run memory -- search --query &quot;…&quot;</code>
          </p>
        ) : (
          <div className="grid gap-1.5 sm:grid-cols-3">
            <SourceTile
              Icon={FileText}
              label="docs"
              count={summary.doc}
              hint="pulseos architecture docs"
            />
            <SourceTile
              Icon={Users}
              label="council"
              count={summary.council}
              hint="recorded council runs"
            />
            <SourceTile
              Icon={MessageSquareWarning}
              label="feedback"
              count={summary.feedback}
              hint="local-model invocations"
            />
          </div>
        )}
        <p className="border-t border-border pt-2 text-[10px] text-muted">
          {summary.embedded} of {summary.total} chunks carry a nomic embedding
          {summary.embedded < summary.total
            ? " — the rest fall back to keyword retrieval"
            : ""}
          .
        </p>
      </CardContent>
    </Card>
  );
}
