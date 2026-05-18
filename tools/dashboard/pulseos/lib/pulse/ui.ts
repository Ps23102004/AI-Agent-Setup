/**
 * PulseOS Observer — shared UI helpers (colours + labels).
 * Pure, no React — safe to import anywhere.
 */

import type { GraphNode } from "./schema";

/** SVG fill colours for graph-node statuses (task status, liveness, or "touched"). */
export const STATUS_HEX: Record<string, string> = {
  idle: "#64748b",
  running: "#5b8cff",
  blocked: "#fb7185",
  "needs-human": "#fbbf24",
  reviewing: "#a78bfa",
  done: "#34d399",
  failed: "#f43f5e",
  online: "#34d399",
  degraded: "#fbbf24",
  offline: "#475569",
  dormant: "#3f4654",
  unknown: "#64748b",
  touched: "#38bdf8",
};

/** Stroke colours for graph-edge kinds. */
export const EDGE_HEX: Record<string, string> = {
  handoff: "#5b8cff",
  dependency: "#3a3f4d",
  communication: "#a78bfa",
};

const PILL: Record<string, string> = {
  idle: "border-slate-600/40 bg-slate-600/15 text-slate-300",
  running: "border-accent/30 bg-accent/10 text-accent",
  blocked: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  "needs-human": "border-amber-500/30 bg-amber-500/10 text-amber-300",
  reviewing: "border-violet-500/30 bg-violet-500/10 text-violet-300",
  done: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  failed: "border-rose-500/30 bg-rose-500/10 text-rose-300",
  online: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
  degraded: "border-amber-500/30 bg-amber-500/10 text-amber-300",
  offline: "border-slate-600/40 bg-slate-600/15 text-slate-400",
  dormant: "border-slate-600/40 bg-slate-600/10 text-slate-500",
  unknown: "border-slate-600/40 bg-slate-600/15 text-slate-400",
  touched: "border-sky-500/30 bg-sky-500/10 text-sky-300",
};

/** Tailwind classes for a status pill. */
export function statusPill(status: string): string {
  return PILL[status] ?? PILL.unknown;
}

/** Short display label for a graph node (file → basename, task → truncated). */
export function shortLabel(node: GraphNode): string {
  if (node.kind === "file") {
    const parts = node.label.split("/");
    return parts[parts.length - 1] ?? node.label;
  }
  if (node.kind === "task" && node.label.length > 22) return `${node.label.slice(0, 21)}…`;
  return node.label;
}
