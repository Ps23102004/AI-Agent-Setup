import type { EdgeKind, NodeKind } from "./types";

/** Static definition of one orchestration-graph node (live status is layered on at request time). */
export interface NodeDef {
  id: string;
  label: string;
  role: string;
  kind: NodeKind;
  layer: string;
  position: { x: number; y: number };
}

/**
 * The layered AI-OS topology. Positions are fixed (Codex Phase 1 constraint:
 * "fixed initial graph layout"). Top -> bottom = review -> operator -> tools
 * -> specialist/swarm -> bus/observability.
 */
export const NODES: NodeDef[] = [
  { id: "codex",      label: "Codex",       role: "Reviewer · Planner · Manager", kind: "role",    layer: "review",        position: { x: 470, y: 0 } },
  { id: "claude",     label: "Claude Code", role: "Implementation Operator",      kind: "role",    layer: "operator",      position: { x: 470, y: 150 } },
  { id: "gitnexus",   label: "GitNexus",    role: "Code Graph · Blast Radius",    kind: "runtime", layer: "tool",          position: { x: 40,  y: 320 } },
  { id: "obsidian",   label: "Obsidian",    role: "Memory · Reference",           kind: "runtime", layer: "tool",          position: { x: 320, y: 320 } },
  { id: "local-llm",  label: "Local LLM",   role: "Ollama Models",                kind: "runtime", layer: "tool",          position: { x: 600, y: 320 } },
  { id: "openclaw",   label: "OpenClaw",    role: "Channel · External IO",        kind: "runtime", layer: "tool",          position: { x: 880, y: 320 } },
  { id: "octogent",   label: "Octogent",    role: "Specialist Agent Layer",       kind: "runtime", layer: "specialist",    position: { x: 320, y: 500 } },
  { id: "ruflo",      label: "RuFlo",       role: "Parallel Swarm Execution",     kind: "runtime", layer: "swarm",         position: { x: 600, y: 500 } },
  { id: "task-queue", label: "Task Queue",  role: "Orchestration Event Bus",      kind: "runtime", layer: "bus",           position: { x: 470, y: 670 } },
  { id: "pulseos",    label: "PulseOS",     role: "Monitoring Dashboard",         kind: "runtime", layer: "observability", position: { x: 820, y: 670 } },
];

/**
 * Edges of the orchestration graph.
 * - `structure` = the layered command topology (static — no live event source).
 * - `telemetry` = real event routes; these animate when a real event from the
 *   source node arrives on the bus.
 */
export const EDGES: { id: string; source: string; target: string; kind: EdgeKind }[] = [
  { id: "e-codex-claude",    source: "codex",      target: "claude",     kind: "structure" },
  { id: "e-claude-gitnexus", source: "claude",     target: "gitnexus",   kind: "structure" },
  { id: "e-claude-obsidian", source: "claude",     target: "obsidian",   kind: "structure" },
  { id: "e-claude-localllm", source: "claude",     target: "local-llm",  kind: "structure" },
  { id: "e-claude-openclaw", source: "claude",     target: "openclaw",   kind: "structure" },
  { id: "e-claude-octogent", source: "claude",     target: "octogent",   kind: "structure" },
  { id: "e-octogent-ruflo",  source: "octogent",   target: "ruflo",      kind: "structure" },
  { id: "e-gitnexus-bus",    source: "gitnexus",   target: "task-queue", kind: "telemetry" },
  { id: "e-obsidian-bus",    source: "obsidian",   target: "task-queue", kind: "telemetry" },
  { id: "e-localllm-bus",    source: "local-llm",  target: "task-queue", kind: "telemetry" },
  { id: "e-openclaw-bus",    source: "openclaw",   target: "task-queue", kind: "telemetry" },
  { id: "e-octogent-bus",    source: "octogent",   target: "task-queue", kind: "telemetry" },
  { id: "e-ruflo-bus",       source: "ruflo",      target: "task-queue", kind: "telemetry" },
  { id: "e-bus-pulseos",     source: "task-queue", target: "pulseos",    kind: "telemetry" },
];
