"use client";

import { Brain } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  brainNode,
  summarizeBrainGraph,
  type BrainEdge,
  type BrainGraph,
  type BrainNode,
} from "@/lib/pulse/neural-brain";

/** Stroke colour for an edge — flowing edges glow, idle edges are dim. */
function edgeStroke(edge: BrainEdge): string {
  if (!edge.flowing) return "#334155"; // slate-700 — idle
  switch (edge.kind) {
    case "model-call":
      return "#34d399"; // emerald-400
    case "memory":
      return "#a78bfa"; // violet-400
    case "feedback":
      return "#fbbf24"; // amber-400
    case "gate":
      return "#f472b6"; // pink-400
    default:
      return "#38bdf8"; // sky-400
  }
}

/** Fill colour for a node — honest: real+live glows, simulated is amber. */
function nodeFill(node: BrainNode): string {
  if (node.capability === "simulated") return "#b45309"; // amber-700 — simulated
  if (node.kind === "core") return "#10b981"; // emerald-500 — the core
  if (node.kind === "gate") return node.live ? "#ec4899" : "#831843"; // pink — gate
  return node.live ? "#34d399" : "#475569"; // emerald-400 live / slate-600 idle
}

/** Radius for a node by kind. */
function nodeRadius(node: BrainNode): number {
  if (node.kind === "core") return 7;
  if (node.kind === "gate") return 3.2;
  return 4.4;
}

/** One graph edge — a line, animated with a flowing dash when it is flowing. */
function EdgeLine({ edge, graph }: { edge: BrainEdge; graph: BrainGraph }) {
  const from = brainNode(graph, edge.from);
  const to = brainNode(graph, edge.to);
  if (!from || !to) return null;
  const stroke = edgeStroke(edge);
  return (
    <line
      x1={from.x}
      y1={from.y}
      x2={to.x}
      y2={to.y}
      stroke={stroke}
      strokeWidth={edge.flowing ? 0.7 : 0.4}
      strokeDasharray={edge.flowing ? "2 1.5" : undefined}
      strokeLinecap="round"
      opacity={edge.flowing ? 0.95 : 0.5}
    >
      {/* A flowing edge animates its dash — a real pulse, shown only when the
          backing records exist. An idle edge is static. */}
      {edge.flowing && (
        <animate
          attributeName="stroke-dashoffset"
          from="7"
          to="0"
          dur="0.9s"
          repeatCount="indefinite"
        />
      )}
    </line>
  );
}

/** One graph node — a circle (pulsing when live) with a capability ring. */
function NodeCircle({ node }: { node: BrainNode }) {
  const r = nodeRadius(node);
  const fill = nodeFill(node);
  return (
    <g>
      {/* A live node emits a soft expanding halo — derived from real activity. */}
      {node.live && node.capability === "real" && (
        <circle cx={node.x} cy={node.y} r={r} fill="none" stroke={fill} strokeWidth={0.5} opacity={0.5}>
          <animate attributeName="r" from={r} to={r + 4} dur="1.8s" repeatCount="indefinite" />
          <animate attributeName="opacity" from="0.5" to="0" dur="1.8s" repeatCount="indefinite" />
        </circle>
      )}
      <circle cx={node.x} cy={node.y} r={r} fill={fill} stroke="#0f172a" strokeWidth={0.5} />
      {/* The capability ring — emerald for real, amber-dashed for simulated. */}
      <circle
        cx={node.x}
        cy={node.y}
        r={r + 1.1}
        fill="none"
        stroke={node.capability === "real" ? "#10b981" : "#f59e0b"}
        strokeWidth={0.45}
        strokeDasharray={node.capability === "simulated" ? "1 1" : undefined}
        opacity={0.8}
      />
      <text
        x={node.x}
        y={node.y + r + 3.4}
        textAnchor="middle"
        fontSize={2.7}
        fill="#cbd5e1"
        fontWeight={node.kind === "core" ? 700 : 500}
      >
        {node.label}
      </text>
    </g>
  );
}

/** A small legend swatch. */
function Swatch({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className="inline-block h-2 w-2 rounded-full border"
        style={{ backgroundColor: color, borderColor: color, borderStyle: dashed ? "dashed" : "solid" }}
      />
      <span className="text-muted">{label}</span>
    </span>
  );
}

/**
 * The neural-brain UI foundation — PulseOS Phase 27.
 *
 * A read-only, commandless visualization: the PulseOS Core, the 8 tentacles in
 * a ring, the two safety gates, and the flowing edges between them — rendered
 * as a brain/network graph.
 *
 * Honest by construction: every node shows a `real` / `simulated` badge ring;
 * every edge "flows" only when the real records that back it exist (model-call
 * pulses, memory-retrieval pulses, the feedback loop, the approval/action
 * gates). A live node emits a halo. There is **no fake live state** and **no
 * action control** — no buttons, no dispatch, no run. This is the design
 * foundation; the final aesthetic is the roadmap in
 * docs/ai-os/pulseos/43-phase-27-neural-brain-ui.md.
 */
export function NeuralBrain({ graph }: { graph: BrainGraph }) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-1.5">
          <Brain className="h-3.5 w-3.5 text-accent" />
          Neural brain — graph foundation
        </CardTitle>
        <span className="text-[11px] text-muted">{summarizeBrainGraph(graph)}</span>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="rounded-md border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[10px] text-sky-200/90">
          Phase 27 — the neural-brain UI <span className="text-slate-300">foundation</span>:
          the core, 8 tentacles, and 2 safety gates as a network graph. Every
          node is badged <span className="text-emerald-300">real</span> or{" "}
          <span className="text-amber-300">simulated</span>; every edge flows
          only when the real records backing it exist — model-call &amp; memory
          pulses, the feedback loop, the approval/action gates. No fake live
          state, no action controls. Final aesthetic: see the visual roadmap in
          <code> docs/ai-os/pulseos/43</code>.
        </p>

        <div className="rounded-md border border-border bg-[#0b1120] p-1">
          <svg viewBox="0 0 100 100" className="h-auto w-full" role="img" aria-label="PulseOS neural-brain graph">
            <g>
              {graph.edges.map((edge) => (
                <EdgeLine key={edge.id} edge={edge} graph={graph} />
              ))}
            </g>
            <g>
              {graph.nodes.map((node) => (
                <NodeCircle key={node.id} node={node} />
              ))}
            </g>
          </svg>
        </div>

        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[9px]">
          <Swatch color="#34d399" label="real · live" />
          <Swatch color="#475569" label="real · idle" />
          <Swatch color="#b45309" label="simulated" dashed />
          <Swatch color="#ec4899" label="safety gate" />
          <span className="text-muted">·</span>
          <Swatch color="#34d399" label="model-call pulse" />
          <Swatch color="#a78bfa" label="memory pulse" />
          <Swatch color="#fbbf24" label="feedback loop" />
          <Swatch color="#38bdf8" label="handoff" />
        </div>

        <p className="border-t border-border pt-2 text-[10px] text-muted">
          Read-only — Phase 27 neural-brain foundation. A flowing edge means real
          appended records exist; an idle edge means none. The dashboard renders
          this graph — it has no run button, no dispatch, and no action surface.
        </p>
      </CardContent>
    </Card>
  );
}
