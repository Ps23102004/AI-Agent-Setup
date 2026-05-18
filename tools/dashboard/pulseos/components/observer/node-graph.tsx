"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { GraphNode, PulseGraph } from "@/lib/pulse/schema";
import { EDGE_HEX, STATUS_HEX, shortLabel } from "@/lib/pulse/ui";
import { cn } from "@/lib/utils";

const NODE_RADIUS: Record<GraphNode["kind"], number> = {
  task: 30,
  agent: 19,
  tool: 19,
  project: 14,
  file: 9,
};

const LEGEND = [
  { label: "running", color: STATUS_HEX.running },
  { label: "needs-human", color: STATUS_HEX["needs-human"] },
  { label: "reviewing", color: STATUS_HEX.reviewing },
  { label: "done", color: STATUS_HEX.done },
  { label: "degraded", color: STATUS_HEX.degraded },
  { label: "offline", color: STATUS_HEX.offline },
];

/**
 * The PulseOS Canvas — a dependency-free SVG node graph. Renders the derived
 * graph only; it never mutates state and has no action controls. Edges exist
 * because real events exist (no synthetic telemetry); handoff/communication
 * edges animate to show a real flow happened.
 */
export function NodeGraph({
  graph,
  selectedId,
  onSelect,
}: {
  graph: PulseGraph;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const pos = new Map(graph.nodes.map((n) => [n.id, n]));

  return (
    <Card className="h-full">
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Canvas — node graph</CardTitle>
        <span className="text-[11px] text-muted">{graph.nodes.length} nodes · {graph.edges.length} edges</span>
      </CardHeader>
      <CardContent>
        <svg viewBox="0 0 800 600" className="w-full" role="img" aria-label="PulseOS node graph">
          {/* Edges */}
          {graph.edges.map((e) => {
            const a = pos.get(e.from);
            const b = pos.get(e.to);
            if (!a || !b) return null;
            const animated = e.kind === "handoff" || e.kind === "communication";
            return (
              <line
                key={e.id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={EDGE_HEX[e.kind]}
                strokeWidth={animated ? 2 : 1.25}
                strokeOpacity={e.kind === "dependency" ? 0.55 : 0.9}
                strokeDasharray={animated ? "6 5" : undefined}
              >
                {animated && (
                  <animate
                    attributeName="stroke-dashoffset"
                    from="22"
                    to="0"
                    dur="1.1s"
                    repeatCount="indefinite"
                  />
                )}
              </line>
            );
          })}

          {/* Nodes */}
          {graph.nodes.map((n) => {
            const r = NODE_RADIUS[n.kind];
            const selected = n.id === selectedId;
            return (
              <g
                key={n.id}
                transform={`translate(${n.x} ${n.y})`}
                className="cursor-pointer"
                onClick={() => onSelect(n.id)}
                role="button"
                aria-label={`${n.kind}: ${n.label}`}
              >
                {selected && (
                  <circle r={r + 6} fill="none" stroke="#5b8cff" strokeWidth={1.5} strokeOpacity={0.9} />
                )}
                <circle
                  r={r}
                  fill={STATUS_HEX[n.status] ?? STATUS_HEX.unknown}
                  fillOpacity={n.kind === "project" ? 0.25 : 0.9}
                  stroke={STATUS_HEX[n.status] ?? STATUS_HEX.unknown}
                  strokeWidth={1.5}
                />
                {n.kind === "task" && (
                  <text textAnchor="middle" dy="3" className="fill-white text-[9px] font-semibold">
                    {n.status}
                  </text>
                )}
                <text
                  textAnchor="middle"
                  dy={r + 13}
                  className={cn(
                    "text-[10px]",
                    selected ? "fill-slate-100 font-medium" : "fill-slate-400",
                  )}
                >
                  {shortLabel(n)}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border pt-3 text-[11px] text-muted">
          {LEGEND.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: l.color }} />
              {l.label}
            </span>
          ))}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4" style={{ background: EDGE_HEX.handoff }} /> handoff
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4" style={{ background: EDGE_HEX.dependency }} /> dependency
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
