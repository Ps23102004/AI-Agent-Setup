// Shared types for PulseCore (client + server safe).

export type NodeKind = "role" | "runtime";
export type NodeState = "online" | "degraded" | "offline" | "dormant" | "idle" | "unknown";
export type EdgeKind = "structure" | "telemetry";
export type StreamLevel = "info" | "ok" | "warn" | "error";

export interface NodeCheck {
  label: string;
  ok: boolean;
  detail: string;
}

export interface NodeLink {
  label: string;
  url: string;
}

/** Normalized status produced by every adapter. */
export interface NodeStatus {
  state: NodeState;
  detail: string;
  checks: NodeCheck[];
  links: NodeLink[];
}

/** A node in the orchestration graph (topology + live status). */
export interface GraphNode {
  id: string;
  label: string;
  role: string;
  kind: NodeKind;
  layer: string;
  position: { x: number; y: number };
  state: NodeState;
  detail: string;
  checks: NodeCheck[];
  links: NodeLink[];
  /** Timestamp of the most recent real event from this node, or null. */
  lastEventAt: number | null;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
}

/** Payload returned by GET /api/graph. */
export interface GraphResponse {
  ts: number;
  nodes: GraphNode[];
  edges: GraphEdge[];
}

/**
 * Event emitted on the real orchestration event bus (SSE /api/stream).
 * Every event has a real source — there is no synthetic feed.
 */
export interface StreamEvent {
  type: "event" | "hello";
  id?: string;
  ts: number;
  /** Node id of the originating system. */
  source?: string;
  level?: StreamLevel;
  kind?: string;
  message?: string;
}
