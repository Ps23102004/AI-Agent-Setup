/**
 * PulseOS Observer — event + Hub-state schema.
 *
 * The single source of truth for the shapes the Observer reads. Built first,
 * per the Codex review (schema before UI). Pure types + constants — no React,
 * no I/O, client- and server-safe.
 *
 * Design refs: docs/ai-os/pulseos/06-event-schema.md,
 * docs/ai-os/pulseos/events/pulse-event.schema.json
 */

// ── Enumerations ────────────────────────────────────────────────────────────

/** The 9 PulseOS rails — scoped lanes of the workflow. */
export const PULSE_RAILS = [
  "codex",
  "claude",
  "gitnexus",
  "research",
  "local-llm",
  "memory",
  "phone",
  "dashboard",
  "validation",
] as const;
export type PulseRail = (typeof PULSE_RAILS)[number];

/**
 * The advisory rails — `research` (ChatGPT/Gemini/Grok) and `local-llm`
 * (Ollama). Their events are **advisory only**: never a verified fact, never
 * an approval, never authority to act. PulseOS *displays* these events if the
 * operator manually emits them — it never calls a research provider or a local
 * model itself (`04-agent-rails.md`).
 */
export const ADVISORY_RAILS = ["research", "local-llm"] as const;
export type AdvisoryRail = (typeof ADVISORY_RAILS)[number];

/** The 15 PulseOS event types. */
export const PULSE_EVENT_TYPES = [
  "task.created",
  "agent.started",
  "agent.message",
  "agent.handoff",
  "file.touched",
  "gitnexus.analysis",
  "codex.plan.ready",
  "claude.execution.started",
  "test.started",
  "test.failed",
  "test.passed",
  "human.approval.required",
  "phone.report.sent",
  "memory.updated",
  "task.completed",
] as const;
export type PulseEventType = (typeof PULSE_EVENT_TYPES)[number];

export const PULSE_SEVERITIES = ["info", "warn", "error"] as const;
export type PulseSeverity = (typeof PULSE_SEVERITIES)[number];

/** Task lifecycle states — also drive node colour on the Canvas. */
export const TASK_STATUSES = [
  "idle",
  "running",
  "blocked",
  "needs-human",
  "reviewing",
  "done",
  "failed",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Liveness of a tool/agent node (not a task). */
export type Liveness = "online" | "degraded" | "offline" | "dormant" | "unknown";

/** A liveness verdict for one node, with an honest one-line reason. */
export interface LivenessInfo {
  liveness: Liveness;
  note?: string;
}

/** Where the Observer's event log came from — the local runtime log, or the fixture. */
export type EventSource = "fixture" | "local";

/** Whether tool/agent liveness is real (one-shot probes) or from the fixture. */
export type LivenessSource = "fixture" | "live";

/** Status of one infrastructure signal. */
export type InfraSignalStatus = "ok" | "warn" | "down" | "unknown";

/**
 * An infrastructure signal — a read-only tool/host fact (NOT a task event).
 * Infrastructure signals are deliberately kept separate from PulseEvents: they
 * carry no `task_id`, no `seq`, no event type, and never enter the event feed.
 */
export interface InfraSignal {
  id: string;
  label: string;
  status: InfraSignalStatus;
  detail: string;
}

// ── Events ──────────────────────────────────────────────────────────────────

/** One append-only event from the PulseOS event log. */
export interface PulseEvent {
  id: string;
  seq: number;
  ts: string;
  type: PulseEventType;
  task_id: string;
  rail: PulseRail;
  summary: string;
  severity: PulseSeverity;
  payload: Record<string, unknown>;
}

/**
 * Payload keys that would make an event imperative, authority-bearing, or
 * secret-bearing. An event *describes a fact that already happened* — it must
 * never instruct, authorize, or carry credentials (`12-emission-protocol.md`).
 *
 * This is the canonical list. Both the emitter (`pulse-emit`) and the reader
 * (`validateEvent`) reject any event whose payload contains one of these keys
 * — defence in depth: the local event log is a plain file, so the reader must
 * not trust that the emitter was the only writer. `pulse-emit.mjs` keeps a
 * mirror copy; a parity test fails the build on drift.
 */
export const FORBIDDEN_PAYLOAD_KEYS = [
  "command",
  "cmd",
  "exec",
  "run",
  "script",
  "shell",
  "eval",
  "action",
  "dispatch",
  "callback",
  "webhook",
  "approve",
  "approved",
  "authorize",
  "authorized",
  "grant",
  "permission",
  "secret",
  "token",
  "apikey",
  "api_key",
  "password",
  "credential",
  "next_action",
  "nextstep",
  "next_step",
] as const;

// ── Hub state ───────────────────────────────────────────────────────────────

export interface HubTask {
  id: string;
  title: string;
  project: string;
  parent: string | null;
  obsidian_note?: string;
  created_at: string;
}

/** An agent or tool node in the registry. */
export interface HubAgent {
  id: string;
  label: string;
  rail: PulseRail;
  kind: "agent" | "tool";
  liveness: Liveness;
  /** Honest one-line reason for a non-online liveness. */
  note?: string;
}

export interface HubProject {
  id: string;
  label: string;
}

/** Mock transcript for a session — read-only scrollback only. */
export interface HubSession {
  id: string;
  task_id: string;
  /** rail id -> transcript lines. */
  transcripts: Record<string, string[]>;
}

export interface HubState {
  generated_at: string;
  /** Operating phase label shown on the safety rail, e.g. "P1 Observer". */
  phase: string;
  tasks: HubTask[];
  agents: HubAgent[];
  projects: HubProject[];
  sessions: HubSession[];
}

// ── Derived graph ───────────────────────────────────────────────────────────

export type GraphNodeKind = "task" | "agent" | "tool" | "project" | "file";

/** A node placed for rendering. Status is a task status OR a liveness OR "touched". */
export interface GraphNode {
  id: string;
  kind: GraphNodeKind;
  label: string;
  rail?: PulseRail;
  status: TaskStatus | Liveness | "touched";
  /** Layout coordinates in the 0–800 × 0–600 viewBox. */
  x: number;
  y: number;
}

export type GraphEdgeKind = "handoff" | "dependency" | "communication";

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  kind: GraphEdgeKind;
  label?: string;
}

export interface PulseGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

// ── Strands ─────────────────────────────────────────────────────────────────

export interface StrandStep {
  rail: PulseRail;
  action: string;
  /** The event type whose presence marks this step reached (if any). */
  marks?: PulseEventType;
}

export interface Strand {
  id: string;
  name: string;
  /** Which projects/tasks this strand fits. */
  appliesTo: string;
  steps: StrandStep[];
}

export type StrandStepState = "done" | "current" | "pending" | "blocked";

// ── Session ledger ──────────────────────────────────────────────────────────

/**
 * One run's current state, derived from its events. The session ledger answers
 * "what is each PulseOS run doing?" — it is computed, never stored, and is a
 * pure function of the append-only event log plus the Hub registry.
 */
export interface SessionLedgerEntry {
  taskId: string;
  /** Hub task title if the task is registered, else the task id itself. */
  title: string;
  /** Hub task project if registered, else "unregistered". */
  project: string;
  /** Whether the task id is present in the Hub registry. */
  registered: boolean;
  /** Derived task status — a function of the event log, never stored. */
  status: TaskStatus;
  eventCount: number;
  /** Timestamp of the first / most-recent event for this task. */
  firstTs: string;
  lastTs: string;
  /** The most-recent event — what the run last did. */
  lastEventType: PulseEventType;
  lastSummary: string;
  /** Rail of the most-recent event — where the run currently is. */
  currentRail: PulseRail;
  /** The strand template this run is matched against. */
  strandName: string;
  stepsDone: number;
  stepsTotal: number;
  /**
   * Strand checkpoints the run has effectively passed (a later step is done)
   * but whose own marking event was never emitted — gaps in the event log.
   * Each entry is a `rail · action` label.
   */
  missingCheckpoints: string[];
}

// ── Memory links ────────────────────────────────────────────────────────────

/**
 * A run's Obsidian memory-logging state, per the "update Obsidian after major
 * work" discipline:
 * - `logged`  — at least one `memory.updated` event was recorded.
 * - `missing` — the run is finished (done/failed) but nothing was logged.
 * - `pending` — the run is still active; a memory log is not yet expected.
 */
export type MemoryLogStatus = "logged" | "missing" | "pending";

/**
 * Links one run to its Obsidian memory: the Hub note it is associated with and
 * whether the work has been logged. Derived, read-only — PulseOS never writes
 * the vault and never emits a `memory.updated` event itself.
 */
export interface MemoryLink {
  taskId: string;
  title: string;
  /** The Hub task's linked Obsidian note (relative vault path), or null. */
  note: string | null;
  /** Count of `memory.updated` events emitted for this task. */
  memoryEventCount: number;
  /** Timestamp of the most-recent `memory.updated` event, or null. */
  lastMemoryTs: string | null;
  status: MemoryLogStatus;
}
