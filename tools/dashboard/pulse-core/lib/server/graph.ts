import { EDGES, NODES } from "@/lib/graph-topology";
import type { GraphNode, GraphResponse, NodeStatus } from "@/lib/types";

import { getCollectors } from "./collector";
import { getEventBus, type OrchestrationBus } from "./event-bus";

/** Role nodes (Codex, Claude) have no live telemetry source in Phase 1. */
function roleStatus(detail: string): NodeStatus {
  return { state: "idle", detail, checks: [], links: [] };
}

/** The Task Queue node represents the orchestration event bus itself. */
function busStatus(bus: OrchestrationBus): NodeStatus {
  const recent = bus.recent();
  return {
    state: recent.length > 0 ? "online" : "idle",
    detail: `Orchestration event bus · ${recent.length} event(s) buffered`,
    checks: [{ label: "event bus", ok: true, detail: `${recent.length} recent events in ring buffer` }],
    links: [],
  };
}

/**
 * Assemble the live orchestration graph: the fixed topology (nodes + edges)
 * with each node's normalized adapter status and last-real-event timestamp
 * layered on. The Task Queue node's lastEventAt reflects ANY bus event.
 */
export function buildGraph(): GraphResponse {
  const bus = getEventBus();
  const c = getCollectors();

  const statusFor = (id: string): NodeStatus => {
    switch (id) {
      case "gitnexus":
        return c.gitnexus.getStatus();
      case "openclaw":
        return c.openclaw.getStatus();
      case "ruflo":
        return c.ruflo.getStatus();
      case "octogent":
        return c.octogent.getStatus();
      case "local-llm":
        return c.ollama.getStatus();
      case "obsidian":
        return c.obsidian.getStatus();
      case "pulseos":
        return c.pulseos.getStatus();
      case "task-queue":
        return busStatus(bus);
      case "codex":
        return roleStatus(
          "Top-level reviewer / planner / manager. Role node — no live telemetry source in Phase 1.",
        );
      case "claude":
        return roleStatus(
          "Implementation operator. Role node — no live telemetry source in Phase 1.",
        );
      default:
        return { state: "unknown", detail: "no adapter", checks: [], links: [] };
    }
  };

  const nodes: GraphNode[] = NODES.map((def) => {
    const status = statusFor(def.id);
    const lastEventAt = def.id === "task-queue" ? bus.lastAnyEventAt() : bus.lastEventAt(def.id);
    return {
      id: def.id,
      label: def.label,
      role: def.role,
      kind: def.kind,
      layer: def.layer,
      position: def.position,
      state: status.state,
      detail: status.detail,
      checks: status.checks,
      links: status.links,
      lastEventAt,
    };
  });

  return { ts: Date.now(), nodes, edges: EDGES };
}
