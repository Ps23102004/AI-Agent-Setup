"use client";

import { BookMarked, CheckCircle2, FileText } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MemoryLink, MemoryLogStatus } from "@/lib/pulse/schema";
import { cn } from "@/lib/utils";

/** Compact `YYYY-MM-DD HH:MM` rendering of an ISO timestamp. */
function fmtTs(ts: string): string {
  return ts.length >= 16 ? `${ts.slice(0, 10)} ${ts.slice(11, 16)}` : ts;
}

const STATUS_PILL: Record<MemoryLogStatus, string> = {
  logged: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  missing: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  pending: "border-slate-600/40 bg-slate-600/15 text-slate-400",
};

/**
 * The manual "update Obsidian after major work" discipline, shown as a static
 * checklist. It is operator discipline — there is no executable binding and no
 * "run" control (mirrors the AI-OS logging rules in `.claude/CLAUDE.md`).
 */
const LOGGING_CHECKLIST: readonly string[] = [
  "Append an entry to 06 - AI Setup/04 - Installation Log.md",
  "Update the relevant project note / Journal",
  "Record what changed · why · files touched · follow-ups",
  "Emit a manual memory.updated event with pulse-emit",
];

function StatusPill({ status }: { status: MemoryLogStatus }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
        STATUS_PILL[status],
      )}
    >
      {status}
    </span>
  );
}

/** One run's link to its Obsidian memory — note + logging status. */
function LinkRow({ link }: { link: MemoryLink }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 p-2.5">
      <div className="flex items-center gap-2">
        <span className="truncate text-[12px] font-semibold text-slate-100">{link.title}</span>
        <StatusPill status={link.status} />
      </div>

      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-muted">
        <FileText className="h-3 w-3 shrink-0" />
        {link.note ? (
          <span className="truncate font-mono text-slate-300">{link.note}</span>
        ) : (
          <span className="italic">no linked Obsidian note</span>
        )}
      </div>

      <div className="mt-0.5 text-[10px] text-muted">
        {link.memoryEventCount} memory.updated event{link.memoryEventCount === 1 ? "" : "s"}
        {link.lastMemoryTs && <> · last {fmtTs(link.lastMemoryTs)}</>}
        {link.status === "missing" && (
          <span className="text-rose-300/80"> · logging expected — not recorded</span>
        )}
      </div>
    </li>
  );
}

/**
 * The memory-links panel — each run's Obsidian note and whether its work has
 * been logged, plus the manual logging-discipline checklist.
 *
 * Pure display. Status is derived upstream from the event log; this component
 * stores nothing and writes nothing. PulseOS never touches the vault — it only
 * shows whether the operator's logging discipline was followed.
 */
export function MemoryLinks({ links }: { links: MemoryLink[] }) {
  const missing = links.filter((l) => l.status === "missing").length;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <BookMarked className="h-3.5 w-3.5 text-accent" />
          Memory links
        </CardTitle>
        <span className="text-[11px] text-muted">
          {links.length} run{links.length === 1 ? "" : "s"}
          {missing > 0 && <span className="text-rose-300/80"> · {missing} unlogged</span>}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        {links.length === 0 ? (
          <p className="text-[11px] text-muted">no runs in the event log</p>
        ) : (
          <ul className="space-y-2">
            {links.map((l) => (
              <LinkRow key={l.taskId} link={l} />
            ))}
          </ul>
        )}

        <div>
          <p className="mb-1 text-[11px] font-medium text-muted">
            Logging discipline — manual checklist
          </p>
          <ul className="space-y-1">
            {LOGGING_CHECKLIST.map((step) => (
              <li key={step} className="flex items-start gap-1.5 text-[10px] text-slate-400">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-slate-600" />
                {step}
              </li>
            ))}
          </ul>
        </div>

        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — PulseOS shows logging status; it never writes the vault. The
          checklist is operator discipline, not an executable action.
        </p>
      </CardContent>
    </Card>
  );
}
