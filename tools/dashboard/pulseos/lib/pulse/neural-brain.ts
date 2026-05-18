/**
 * PulseOS — Phase 27: the neural-brain UI foundation (the pure half).
 *
 * Phase 20 gave PulseOS the 8 tentacles as a flat list. Phase 27 builds the
 * **foundation** for a neural-brain view: a graph layout — a core, the 8
 * tentacles in a ring, two safety gates, and the flowing edges between them.
 * It is a DESIGN/PROTOTYPE foundation, not the final aesthetic; the visual
 * roadmap for that lives in docs/ai-os/pulseos/43-phase-27-neural-brain-ui.md.
 *
 * The honesty rule — no fake live state:
 *
 *   - Every node carries a `capability` — `real` (backed by a Phase 15–26
 *     capability) or `simulated` (gated / not yet built). The UI renders the
 *     badge verbatim; it is never guessed.
 *   - Every edge's `flowing` is DERIVED from a real activity count. An edge
 *     flows only when the records that back it exist. A `simulated` node's
 *     edges never flow. There is no animation that implies activity that did
 *     not happen.
 *   - The layout is deterministic and pure — the same `BrainActivity` always
 *     yields the same graph. No randomness, no time-based motion in the data.
 *
 * This module is pure data — the graph model and `deriveBrainGraph`. The
 * rendering (SVG, the flow animation) is in `components/observer/neural-brain.tsx`,
 * which holds NO action control — it is a commandless visualization.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-24-27.md (Codex boundary —
 * "planning/prototype only; commandless observatory; no action controls; no
 * fake live state; observer payload compatibility").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import {
  TENTACLES,
  TENTACLE_IDS,
  deriveTentacleActivity,
  type NeuralCounts,
  type TentacleId,
} from "./neural-ui";

// ── Activity input ──────────────────────────────────────────────────────────

/**
 * The real Observer-payload counts the brain graph derives from. It extends
 * the Phase 20 `NeuralCounts` with the Phase 24–25 signals (feedback, web
 * calls, memory). Every field is a count of REAL append-only records — the
 * graph never invents activity.
 */
export interface BrainActivity extends NeuralCounts {
  /** Phase 24 — recorded `LocalModelFeedback` entries. */
  feedback: number;
  /** Phase 25 — recorded `WebProviderCall` entries. */
  webCalls: number;
  /** Phase 22 — indexed memory items. */
  memoryItems: number;
}

// ── The graph model ─────────────────────────────────────────────────────────

/** A brain node's role in the graph. */
export type BrainNodeKind = "core" | "tentacle" | "gate";

/** Whether a node is backed by a real capability or is still simulated. */
export type BrainCapability = "real" | "simulated";

/** One node in the neural-brain graph — with a deterministic layout position. */
export interface BrainNode {
  id: string;
  label: string;
  kind: BrainNodeKind;
  capability: BrainCapability;
  /** Layout x in a 0–100 viewbox (deterministic). */
  x: number;
  /** Layout y in a 0–100 viewbox (deterministic). */
  y: number;
  /** The count of real records backing this node — 0 for a simulated node. */
  activity: number;
  /** Whether the node is live now — has real activity, or is inherently live. */
  live: boolean;
  /** The cluster this node belongs to (for grouped rendering). */
  cluster: string;
}

/** An edge's kind — what kind of work flows along it. */
export type BrainEdgeKind = "handoff" | "model-call" | "memory" | "feedback" | "gate";

/** One edge in the neural-brain graph. */
export interface BrainEdge {
  id: string;
  /** Source node id. */
  from: string;
  /** Target node id. */
  to: string;
  kind: BrainEdgeKind;
  /**
   * Whether the edge is "flowing" — DERIVED from a real activity count. An edge
   * flows only when the records that back it exist; it is never faked.
   */
  flowing: boolean;
}

/** Counts of a brain graph — real vs simulated, live, flowing. */
export interface BrainGraphSummary {
  nodes: number;
  real: number;
  simulated: number;
  live: number;
  edges: number;
  flowing: number;
}

/** The full neural-brain graph — nodes, edges, and a summary. */
export interface BrainGraph {
  nodes: BrainNode[];
  edges: BrainEdge[];
  summary: BrainGraphSummary;
}

// ── Layout constants ────────────────────────────────────────────────────────

/** The viewbox the layout is computed in — a 0–100 square. */
export const BRAIN_VIEWBOX = 100;
const CORE_X = 50;
const CORE_Y = 50;
const RING_RADIUS = 34;
const GATE_RADIUS = 19;

/** Round a layout coordinate to 2 decimals — deterministic, test-stable. */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** The angle (radians) of tentacle `index` — 8 around the ring, starting at top. */
function tentacleAngle(index: number): number {
  return ((-90 + index * 45) * Math.PI) / 180;
}

// ── Derivation ──────────────────────────────────────────────────────────────

/** Edge kinds that are typed pulses rather than plain handoffs. */
const MODEL_CALL_TENTACLES: ReadonlySet<TentacleId> = new Set<TentacleId>(["coder", "critic"]);

/**
 * Derive the neural-brain graph from the real Observer-payload counts. Pure and
 * deterministic. The layout positions are fixed; the `flowing` / `live` state
 * is derived entirely from the `activity` counts — a simulated node is never
 * live, and an edge flows only when its backing records exist.
 */
export function deriveBrainGraph(activity: BrainActivity): BrainGraph {
  const tentacleStates = deriveTentacleActivity(activity);
  const liveOf = new Map(tentacleStates.map((s) => [s.tentacle.id, s.live]));
  const activityOf = new Map(tentacleStates.map((s) => [s.tentacle.id, s.activity]));

  // ── Nodes ──
  const totalActivity =
    activity.modelInvocations +
    activity.councilRuns +
    activity.phoneSends +
    activity.controlResults +
    activity.approvalGrants +
    activity.feedback +
    activity.webCalls;

  const core: BrainNode = {
    id: "core",
    label: "PulseOS Core",
    kind: "core",
    capability: "real",
    x: CORE_X,
    y: CORE_Y,
    activity: totalActivity,
    live: true,
    cluster: "core",
  };

  const tentacleNodes: BrainNode[] = TENTACLE_IDS.map((id, i) => {
    const t = TENTACLES[id];
    const angle = tentacleAngle(i);
    // The memory tentacle has no payload-count mapping in `deriveTentacleActivity`;
    // its honest activity is the Phase 22 memory-index size.
    const isMemory = id === "memory";
    return {
      id,
      label: t.label,
      kind: "tentacle" as const,
      capability: t.capability,
      x: round2(CORE_X + RING_RADIUS * Math.cos(angle)),
      y: round2(CORE_Y + RING_RADIUS * Math.sin(angle)),
      activity: isMemory ? activity.memoryItems : (activityOf.get(id) ?? 0),
      live: isMemory ? activity.memoryItems > 0 : (liveOf.get(id) ?? false),
      cluster: t.councilRail,
    };
  });

  // Two safety gates — sit between the core and the notifier / validator
  // tentacles (indices 5 and 6). They are real Phase 18 / 19 capabilities.
  const approvalGate: BrainNode = {
    id: "approval-gate",
    label: "Approval Gate",
    kind: "gate",
    capability: "real",
    x: round2(CORE_X + GATE_RADIUS * Math.cos(tentacleAngle(5))),
    y: round2(CORE_Y + GATE_RADIUS * Math.sin(tentacleAngle(5))),
    activity: activity.approvalGrants,
    live: activity.approvalGrants > 0,
    cluster: "gate",
  };
  const actionGate: BrainNode = {
    id: "action-gate",
    label: "Action Gate",
    kind: "gate",
    capability: "real",
    x: round2(CORE_X + GATE_RADIUS * Math.cos(tentacleAngle(6))),
    y: round2(CORE_Y + GATE_RADIUS * Math.sin(tentacleAngle(6))),
    activity: activity.controlResults,
    live: activity.controlResults > 0,
    cluster: "gate",
  };

  const nodes: BrainNode[] = [core, ...tentacleNodes, approvalGate, actionGate];

  // ── Edges ──
  const modelCallFlowing = activity.modelInvocations > 0 || activity.webCalls > 0;
  const tLive = (id: TentacleId): boolean => liveOf.get(id) ?? false;

  const edgeSpecs: { from: string; to: string; kind: BrainEdgeKind; flowing: boolean }[] = [
    // Radial core → tentacle handoffs. Coder/critic are typed model-call pulses;
    // memory is a typed retrieval pulse.
    ...TENTACLE_IDS.filter((id) => id !== "notifier" && id !== "validator").map((id) => {
      const kind: BrainEdgeKind = MODEL_CALL_TENTACLES.has(id)
        ? "model-call"
        : id === "memory"
          ? "memory"
          : "handoff";
      let flowing = tLive(id);
      if (kind === "model-call") flowing = modelCallFlowing;
      if (kind === "memory") flowing = activity.memoryItems > 0;
      return { from: "core", to: id, kind, flowing };
    }),
    // The two safety gates — core → gate → tentacle.
    { from: "core", to: "approval-gate", kind: "gate", flowing: activity.approvalGrants > 0 },
    { from: "approval-gate", to: "notifier", kind: "gate", flowing: activity.phoneSends > 0 },
    { from: "core", to: "action-gate", kind: "gate", flowing: activity.controlResults > 0 },
    { from: "action-gate", to: "validator", kind: "gate", flowing: activity.controlResults > 0 },
    // Inter-tentacle network edges — the brain/web shape.
    { from: "planner", to: "coder", kind: "handoff", flowing: tLive("planner") && tLive("coder") },
    { from: "coder", to: "critic", kind: "handoff", flowing: tLive("coder") && tLive("critic") },
    // The Phase 24 feedback loop — critic's review feeds back to the planner.
    { from: "critic", to: "planner", kind: "feedback", flowing: activity.feedback > 0 },
    {
      from: "researcher",
      to: "memory",
      kind: "handoff",
      flowing: tLive("researcher") && tLive("memory"),
    },
    { from: "memory", to: "planner", kind: "handoff", flowing: tLive("memory") && tLive("planner") },
  ];

  const edges: BrainEdge[] = edgeSpecs.map((e, i) => ({
    id: `edge:${e.from}->${e.to}:${i}`,
    from: e.from,
    to: e.to,
    kind: e.kind,
    flowing: e.flowing,
  }));

  // ── Summary ──
  const summary: BrainGraphSummary = {
    nodes: nodes.length,
    real: nodes.filter((n) => n.capability === "real").length,
    simulated: nodes.filter((n) => n.capability === "simulated").length,
    live: nodes.filter((n) => n.live).length,
    edges: edges.length,
    flowing: edges.filter((e) => e.flowing).length,
  };

  return { nodes, edges, summary };
}

/** Look up a node by id in a graph — for edge rendering. Pure. */
export function brainNode(graph: BrainGraph, id: string): BrainNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}

/** A one-line, human-readable summary of a brain graph. Pure. */
export function summarizeBrainGraph(graph: BrainGraph): string {
  const s = graph.summary;
  return (
    `${s.nodes} nodes (${s.real} real · ${s.simulated} simulated · ${s.live} live) · ` +
    `${s.edges} edges (${s.flowing} flowing)`
  );
}
