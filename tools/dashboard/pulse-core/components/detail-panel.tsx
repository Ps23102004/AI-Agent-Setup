"use client";

import { Check, ExternalLink, Minus, X } from "lucide-react";

import type { GraphNode, NodeState, StreamEvent } from "@/lib/types";
import { cn, timeAgo } from "@/lib/utils";

const STATE_TEXT: Record<NodeState, string> = {
  online: "text-emerald-300",
  degraded: "text-amber-300",
  offline: "text-rose-300",
  dormant: "text-violet-300",
  idle: "text-sky-300",
  unknown: "text-slate-400",
};

interface DetailPanelProps {
  node: GraphNode | null;
  events: StreamEvent[];
  onClose: () => void;
}

export function DetailPanel({ node, events, onClose }: DetailPanelProps) {
  if (!node) return null;
  const nodeEvents = events.filter((e) => e.source === node.id).slice(0, 14);

  return (
    <aside className="absolute right-0 top-0 z-20 flex h-full w-[340px] flex-col overflow-y-auto border-l border-border bg-panel/95 backdrop-blur">
      <div className="flex items-start justify-between gap-2 border-b border-border p-4">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-slate-100">{node.label}</div>
          <div className="text-[11px] text-muted">{node.role}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 text-muted transition-colors hover:text-slate-100"
          aria-label="Close detail panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <div className="text-[10px] uppercase tracking-wide text-muted">Status</div>
          <div className={cn("mt-0.5 text-sm font-semibold", STATE_TEXT[node.state])}>{node.state}</div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">{node.detail}</p>
        </div>

        {node.checks.length > 0 ? (
          <div>
            <div className="mb-1.5 text-[10px] uppercase tracking-wide text-muted">Adapter checks</div>
            <div className="space-y-1.5">
              {node.checks.map((c) => (
                <div key={c.label} className="flex items-start gap-1.5 text-[11px]">
                  {c.ok ? (
                    <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                  ) : (
                    <Minus className="mt-0.5 h-3 w-3 shrink-0 text-muted" />
                  )}
                  <span className="shrink-0 font-medium text-slate-300">{c.label}</span>
                  <span className="min-w-0 text-muted">{c.detail}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <div>
          <div className="mb-1.5 text-[10px] uppercase tracking-wide text-muted">Recent events</div>
          {nodeEvents.length === 0 ? (
            <p className="text-[11px] text-muted">No recent events from this node.</p>
          ) : (
            <div className="space-y-1">
              {nodeEvents.map((e) => (
                <div key={e.id} className="text-[11px] leading-relaxed">
                  <span className="font-mono text-muted">{new Date(e.ts).toLocaleTimeString()} </span>
                  <span className="text-slate-300">{e.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {node.links.length > 0 ? (
          <div>
            <div className="mb-1.5 text-[10px] uppercase tracking-wide text-muted">Links</div>
            <div className="space-y-1">
              {node.links.map((l) => (
                <a
                  key={l.url}
                  href={l.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-[11px] text-accent hover:underline"
                >
                  <ExternalLink className="h-3 w-3" />
                  {l.label}
                </a>
              ))}
            </div>
          </div>
        ) : null}

        <div className="border-t border-border pt-3 text-[10px] leading-relaxed text-muted">
          Read-only — no write actions. Last real event {timeAgo(node.lastEventAt)}.
        </div>
      </div>
    </aside>
  );
}
