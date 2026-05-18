"use client";

import { MessageSquareWarning, RotateCcw } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LocalModelFeedback } from "@/lib/pulse/council";
import type { FeedbackSummary } from "@/lib/pulse/feedback";

/** Compact `HH:MM` from an ISO timestamp. */
function fmtTime(ts: string): string {
  return ts.length >= 16 ? ts.slice(11, 16) : ts;
}

/** Colour for a weakness badge. */
function weaknessClass(weakness: string): string {
  switch (weakness) {
    case "hallucination":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
    case "wrong":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "missing-context":
      return "border-sky-500/30 bg-sky-500/10 text-sky-300";
    default:
      return "border-slate-500/30 bg-slate-500/10 text-slate-300";
  }
}

/** One recorded feedback record. */
function FeedbackCard({ fb }: { fb: LocalModelFeedback }) {
  return (
    <li className="rounded-md border border-border bg-panelhover/40 px-2.5 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <MessageSquareWarning className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        <span className="text-[11px] font-medium text-slate-100">{fb.rail}</span>
        <span className="rounded-full border border-accent/30 bg-accent/10 px-1.5 text-[9px] font-medium text-accent">
          {fb.taskKind}
        </span>
        <span className="font-mono text-[9px] text-muted">run {fb.runId}</span>
        {fb.retryRecommended && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-1.5 text-[9px] font-medium text-amber-300">
            <RotateCcw className="h-2.5 w-2.5" />
            retry advised
          </span>
        )}
        <span className="ml-auto font-mono text-[9px] text-muted">{fmtTime(fb.createdAt)}</span>
      </div>

      <div className="mt-1 flex flex-wrap items-center gap-1 pl-5">
        {fb.weaknesses.map((w) => (
          <span
            key={w}
            className={`rounded-full border px-1.5 text-[9px] font-medium ${weaknessClass(w)}`}
          >
            {w}
          </span>
        ))}
      </div>

      <p className="mt-1 pl-5 text-[10px] text-slate-300">issue: {fb.detail}</p>
      {fb.betterPattern.trim().length > 0 && (
        <p className="mt-0.5 pl-5 text-[10px] text-emerald-200/80">
          better pattern: {fb.betterPattern}
        </p>
      )}
      <p className="mt-1 pl-5 text-[10px] text-muted">
        prompt: {fb.promptSummary} · reviewed by {fb.reviewer}
      </p>
      {fb.reviewNotes.trim().length > 0 && (
        <p className="mt-0.5 pl-5 text-[10px] text-slate-400">notes: {fb.reviewNotes}</p>
      )}
    </li>
  );
}

/**
 * The council feedback-loop panel — PulseOS Phase 24.
 *
 * Pure, read-only display. Each row is a `LocalModelFeedback` — hardened,
 * append-only advisory evidence of what a weak local model got wrong on a
 * council run: the rail, task kind, weaknesses, the issue, a better pattern,
 * and whether a retry is advised.
 *
 * `retryRecommended` is a NOTE. Nothing in PulseOS acts on it — recording or
 * displaying feedback re-invokes no model, queues no work, and creates no
 * approval or action. The feedback log is written only by the manual
 * `pulse-council-run feedback` CLI; the dashboard is display-only.
 */
export function FeedbackPanel({
  feedback,
  summary,
}: {
  feedback: LocalModelFeedback[];
  summary: FeedbackSummary;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <MessageSquareWarning className="h-3.5 w-3.5 text-accent" />
          Council feedback loop
        </CardTitle>
        <span className="text-[11px] text-muted">
          {summary.total} record{summary.total === 1 ? "" : "s"} · {summary.retryRecommended} retry
          advised · read-only
        </span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 24 — when Claude or Codex finds a local model&apos;s council turn
          weak, the reviewer records hardened feedback: model, prompt, weakness,
          missing context, better pattern, and a retry note. It is{" "}
          <span className="text-amber-300">advisory evidence</span> — feedback
          cannot retry, dispatch, approve, or act, and{" "}
          <code>retryRecommended</code> is a note nothing acts on. Captured by the
          manual <code>pulse-council-run feedback</code> CLI; indexed into Phase
          22 memory by <code>pulse-memory</code>.
        </p>
        {feedback.length === 0 ? (
          <p className="text-[11px] text-muted">
            no feedback recorded — run{" "}
            <code className="text-slate-300">
              npm run council-run -- feedback --run &lt;id&gt; --rail qwen …
            </code>
          </p>
        ) : (
          <>
            <div className="grid gap-1.5 sm:grid-cols-4">
              {(["wrong", "missing-context", "hallucination", "weak-pattern"] as const).map(
                (w) => (
                  <div
                    key={w}
                    className="rounded-md border border-border bg-panelhover/30 px-2 py-1.5"
                  >
                    <p className="text-[9px] text-muted">{w}</p>
                    <p className="text-sm font-semibold text-slate-100">
                      {summary.byWeakness[w]}
                    </p>
                  </div>
                ),
              )}
            </div>
            <ul className="space-y-2">
              {feedback.map((fb) => (
                <FeedbackCard key={fb.id} fb={fb} />
              ))}
            </ul>
          </>
        )}
        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 24 council feedback loop. A feedback record describes
          a deliberation; it never instructs one. Claude + Codex review stays the
          trust boundary.
        </p>
      </CardContent>
    </Card>
  );
}
