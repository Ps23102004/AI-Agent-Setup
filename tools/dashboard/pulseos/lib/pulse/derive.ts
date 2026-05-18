/**
 * PulseOS Observer — derivation.
 *
 * Pure functions that turn Hub state + the event log into the things the UI
 * renders: task status, the node graph (with layout), and strand progress.
 * No I/O, no React, deterministic — so they are unit-testable in isolation.
 */

import {
  ADVISORY_RAILS,
  type GraphEdge,
  type GraphNode,
  type HubState,
  type LivenessInfo,
  type PulseEvent,
  type MemoryLink,
  type MemoryLogStatus,
  type PulseGraph,
  type PulseRail,
  type SessionLedgerEntry,
  type Strand,
  type StrandStepState,
  type TaskStatus,
} from "./schema";

// ── Task status ─────────────────────────────────────────────────────────────

/**
 * Derive a task's status by replaying its events in `seq` order. The status is
 * never stored — it is always a function of the append-only log
 * (docs/ai-os/pulseos/06-event-schema.md §"Status / lifecycle derivation").
 */
export function deriveTaskStatus(taskId: string, events: PulseEvent[]): TaskStatus {
  const ordered = events
    .filter((e) => e.task_id === taskId)
    .sort((a, b) => a.seq - b.seq);

  let status: TaskStatus = "idle";

  for (const e of ordered) {
    switch (e.type) {
      case "task.created":
        status = "idle";
        break;
      case "agent.started":
      case "claude.execution.started":
      case "test.started":
      case "agent.handoff":
      case "test.passed":
        status = "running";
        break;
      case "codex.plan.ready":
        status = "reviewing";
        break;
      case "gitnexus.analysis": {
        const risk = String(e.payload.risk ?? "").toLowerCase();
        if (risk === "high" || risk === "critical") status = "blocked";
        break;
      }
      case "human.approval.required":
        status = "needs-human";
        break;
      case "test.failed":
        status = "blocked";
        break;
      case "task.completed": {
        const result = String(e.payload.result ?? "done").toLowerCase();
        status = result === "failed" ? "failed" : "done";
        break;
      }
      // agent.message, file.touched, phone.report.sent, memory.updated
      default:
        break;
    }
  }

  return status;
}

// ── Graph derivation + layout ───────────────────────────────────────────────

const VIEW_W = 800;
const VIEW_H = 600;
const CX = VIEW_W / 2;
const CY = VIEW_H / 2;
const RING_AGENTS = 178;
const RING_PROJECTS = 268;

function ringPos(index: number, count: number, radius: number): { x: number; y: number } {
  // Start at the top (-90°) and distribute evenly clockwise.
  const angle = -Math.PI / 2 + (index / Math.max(1, count)) * Math.PI * 2;
  return { x: CX + radius * Math.cos(angle), y: CY + radius * Math.sin(angle) };
}

/** Map a rail to its primary agent/tool node id (first match in the registry). */
function railNodeId(hub: HubState, rail: PulseRail): string | null {
  return hub.agents.find((a) => a.rail === rail)?.id ?? null;
}

/**
 * Build the node graph. Task(s) at the centre, rails/agents on an inner ring,
 * projects on an outer ring, touched files near the Claude node. Edges are
 * real relationships only — handoffs, dependencies, communication. A rail with
 * no handoff/message simply has no edge (the graph never invents activity).
 */
export function deriveGraph(hub: HubState, events: PulseEvent[]): PulseGraph {
  const nodes: GraphNode[] = [];

  // Tasks — centre (single task) or a tight inner ring (several).
  hub.tasks.forEach((t, i) => {
    const pos =
      hub.tasks.length === 1 ? { x: CX, y: CY } : ringPos(i, hub.tasks.length, 64);
    nodes.push({
      id: t.id,
      kind: "task",
      label: t.title,
      status: deriveTaskStatus(t.id, events),
      x: pos.x,
      y: pos.y,
    });
  });

  // Agents + tools — inner ring.
  hub.agents.forEach((a, i) => {
    const pos = ringPos(i, hub.agents.length, RING_AGENTS);
    nodes.push({
      id: a.id,
      kind: a.kind,
      label: a.label,
      rail: a.rail,
      status: a.liveness,
      x: pos.x,
      y: pos.y,
    });
  });

  // Projects — outer ring.
  hub.projects.forEach((p, i) => {
    const pos = ringPos(i, hub.projects.length, RING_PROJECTS);
    nodes.push({ id: p.id, kind: "project", label: p.label, status: "online", x: pos.x, y: pos.y });
  });

  // Files — derived from file.touched events, clustered near the Claude node.
  const claude = nodes.find((n) => n.rail === "claude");
  const files = new Map<string, string>(); // path -> id
  events
    .filter((e) => e.type === "file.touched")
    .forEach((e) => {
      const path = String(e.payload.path ?? "");
      if (path && !files.has(path)) files.set(path, `file:${path}`);
    });
  [...files.entries()].forEach(([path, id], i) => {
    const ax = claude?.x ?? CX;
    const ay = claude?.y ?? CY;
    nodes.push({
      id,
      kind: "file",
      label: path,
      status: "touched",
      x: ax + 70,
      y: ay + 30 + i * 34,
    });
  });

  // ── Edges ──
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();

  // Handoffs — rail -> rail. Deduped by unordered pair.
  events
    .filter((e) => e.type === "agent.handoff")
    .forEach((e) => {
      const fromRail = e.payload.from_rail as PulseRail | undefined;
      const toRail = e.payload.to_rail as PulseRail | undefined;
      if (!fromRail || !toRail) return;
      const from = railNodeId(hub, fromRail);
      const to = railNodeId(hub, toRail);
      if (!from || !to) return;
      const key = `handoff:${[from, to].sort().join("|")}`;
      if (seen.has(key)) return;
      seen.add(key);
      edges.push({ id: e.id, from, to, kind: "handoff", label: "handoff" });
    });

  // Communication — explicit agent.message edges.
  events
    .filter((e) => e.type === "agent.message")
    .forEach((e) => {
      const from = String(e.payload.from ?? "");
      const to = String(e.payload.to ?? "");
      if (!from || !to) return;
      edges.push({ id: e.id, from, to, kind: "communication", label: "message" });
    });

  // Dependency — task -> its project, and task -> each file it touched.
  hub.tasks.forEach((t) => {
    if (hub.projects.some((p) => p.id === t.project)) {
      edges.push({ id: `dep:${t.id}:${t.project}`, from: t.id, to: t.project, kind: "dependency" });
    }
    for (const [path, id] of files) {
      void path;
      edges.push({ id: `dep:${t.id}:${id}`, from: t.id, to: id, kind: "dependency" });
    }
  });

  return { nodes, edges };
}

// ── Strands ─────────────────────────────────────────────────────────────────

/**
 * The 9 strand templates (docs/ai-os/pulseos/05-strand-templates.md). A strand
 * is a checklist — read-only, no executable binding. `marks` names the event
 * type whose presence means a step has been reached.
 */
export const STRANDS: Strand[] = [
  {
    id: "helix-task",
    name: "Helix Task Strand",
    appliesTo: "helix",
    steps: [
      { rail: "codex", action: "Plan the change", marks: "codex.plan.ready" },
      { rail: "gitnexus", action: "Impact / blast radius", marks: "gitnexus.analysis" },
      { rail: "claude", action: "Execute in workspace", marks: "claude.execution.started" },
      { rail: "validation", action: "Run tests", marks: "test.passed" },
      { rail: "memory", action: "Log to Obsidian", marks: "memory.updated" },
      { rail: "claude", action: "Codex review + complete", marks: "task.completed" },
    ],
  },
  {
    id: "aios-feature",
    name: "AI-OS Feature Build Strand",
    appliesTo: "ai-os",
    steps: [
      { rail: "codex", action: "Plan the feature", marks: "codex.plan.ready" },
      { rail: "gitnexus", action: "Impact analysis", marks: "gitnexus.analysis" },
      { rail: "claude", action: "Execute", marks: "claude.execution.started" },
      { rail: "validation", action: "Tests + typecheck", marks: "test.passed" },
      { rail: "claude", action: "Codex review + commit", marks: "task.completed" },
      { rail: "memory", action: "Log to memory", marks: "memory.updated" },
    ],
  },
  {
    id: "research-to-impl",
    name: "Research-to-Implementation Strand",
    appliesTo: "*",
    steps: [
      { rail: "research", action: "Scout the question" },
      { rail: "research", action: "Gather sources" },
      { rail: "memory", action: "Curate a note", marks: "memory.updated" },
      { rail: "codex", action: "Plan from findings", marks: "codex.plan.ready" },
    ],
  },
  {
    id: "gitnexus-first",
    name: "GitNexus-first Coding Strand",
    appliesTo: "*",
    steps: [
      { rail: "gitnexus", action: "Impact (upstream)", marks: "gitnexus.analysis" },
      { rail: "claude", action: "Execute", marks: "claude.execution.started" },
      { rail: "gitnexus", action: "Detect changes" },
      { rail: "codex", action: "Review", marks: "task.completed" },
    ],
  },
  {
    id: "codex-plan-review",
    name: "Codex Plan-Review Strand",
    appliesTo: "*",
    steps: [
      { rail: "claude", action: "Draft plan / diff" },
      { rail: "codex", action: "Codex CLI review", marks: "codex.plan.ready" },
      { rail: "claude", action: "Apply verdict", marks: "task.completed" },
    ],
  },
  {
    id: "local-llm-experiment",
    name: "Local-LLM Experiment Strand",
    appliesTo: "*",
    steps: [
      { rail: "local-llm", action: "Route bounded task to Ollama" },
      { rail: "local-llm", action: "Capture advisory output" },
      { rail: "codex", action: "Review advisory output", marks: "task.completed" },
    ],
  },
  {
    id: "obsidian-memory-update",
    name: "Obsidian Memory-Update Strand",
    appliesTo: "*",
    steps: [
      { rail: "memory", action: "Draft entry" },
      { rail: "memory", action: "Operator applies to vault", marks: "memory.updated" },
    ],
  },
  {
    id: "phone-approval",
    name: "Phone-Approval Strand",
    appliesTo: "*",
    steps: [
      { rail: "codex", action: "Raise approval request", marks: "human.approval.required" },
      { rail: "phone", action: "Send short summary", marks: "phone.report.sent" },
      { rail: "claude", action: "Record decision + resume", marks: "agent.handoff" },
    ],
  },
  {
    id: "dashboard-event-logging",
    name: "Dashboard Event-Logging Strand",
    appliesTo: "*",
    steps: [
      { rail: "dashboard", action: "Append schema-valid event", marks: "task.created" },
      { rail: "dashboard", action: "Canvas renders it", marks: "task.completed" },
    ],
  },
];

/** Pick the strand that fits a task's project, falling back to the AI-OS one. */
export function strandForProject(project: string): Strand {
  return (
    STRANDS.find((s) => s.appliesTo === project) ??
    STRANDS.find((s) => s.id === "aios-feature") ??
    STRANDS[0]
  );
}

/**
 * Compute the state of each strand step for a task. A step is `done` if its
 * marking event appeared, or if any later step is done. `current` is the first
 * not-done step; the rest are `pending`. `blocked` if the task is blocked and
 * the step is current.
 */
export function deriveStrandProgress(
  strand: Strand,
  taskId: string,
  events: PulseEvent[],
): StrandStepState[] {
  const types = new Set(events.filter((e) => e.task_id === taskId).map((e) => e.type));

  const doneByMark = strand.steps.map((s) => (s.marks ? types.has(s.marks) : false));
  // Fill: a step is done if a later step is done.
  const done = [...doneByMark];
  for (let i = done.length - 2; i >= 0; i--) {
    if (done[i + 1]) done[i] = true;
  }

  const taskBlocked = deriveTaskStatus(taskId, events) === "blocked";
  const firstPending = done.indexOf(false);

  return strand.steps.map((_, i) => {
    if (done[i]) return "done";
    if (i === firstPending) return taskBlocked ? "blocked" : "current";
    return "pending";
  });
}

// ── Liveness ────────────────────────────────────────────────────────────────

/**
 * Merge real liveness onto Hub agent/tool nodes. Pure: returns a new HubState
 * with each agent's `liveness` (and `note`) replaced where the map has an
 * entry, keyed by agent id. Agents absent from the map keep their existing
 * values — liveness is never faked for a node that was not actually checked.
 */
export function mergeLiveness(
  hub: HubState,
  liveness: Record<string, LivenessInfo>,
): HubState {
  return {
    ...hub,
    agents: hub.agents.map((a) => {
      const info = liveness[a.id];
      if (!info) return a;
      return { ...a, liveness: info.liveness, note: info.note ?? a.note };
    }),
  };
}

// ── Session ledger ──────────────────────────────────────────────────────────

/** Task statuses that mean a run is finished — sorted last in the ledger. */
const FINISHED_STATUSES: ReadonlySet<TaskStatus> = new Set<TaskStatus>(["done", "failed"]);

/**
 * Derive the session ledger: one entry per distinct `task_id` seen in the
 * event log — "what is each PulseOS run doing right now?".
 *
 * Pure: a function of Hub state + the event log, no I/O. A `task_id` that has
 * events but is absent from the Hub registry still gets an entry (marked
 * `registered: false`) — the ledger never hides a real run. Each entry's
 * status, strand progress, and missing checkpoints are themselves derived from
 * the same append-only log, so the ledger stores nothing.
 *
 * Entries are ordered active-runs-first, then most-recent activity first.
 */
export function deriveSessionLedger(
  hub: HubState,
  events: PulseEvent[],
): SessionLedgerEntry[] {
  // Group events by task_id, preserving every distinct id seen in the log.
  const byTask = new Map<string, PulseEvent[]>();
  for (const e of events) {
    const list = byTask.get(e.task_id);
    if (list) list.push(e);
    else byTask.set(e.task_id, [e]);
  }

  const entries: SessionLedgerEntry[] = [];
  for (const [taskId, taskEvents] of byTask) {
    const ordered = [...taskEvents].sort((a, b) => a.seq - b.seq);
    const first = ordered[0];
    const last = ordered[ordered.length - 1];

    const hubTask = hub.tasks.find((t) => t.id === taskId);
    const project = hubTask?.project ?? "unregistered";

    const strand = strandForProject(project);
    const states = deriveStrandProgress(strand, taskId, events);
    const stepsDone = states.filter((s) => s === "done").length;

    // A checkpoint is "missing" when the run has effectively passed it (its
    // step is done because a later step completed) but its own marking event
    // was never emitted — a gap in the log, not an executable concern.
    const seenTypes = new Set(ordered.map((e) => e.type));
    const missingCheckpoints = strand.steps
      .filter((step, i) => step.marks !== undefined && states[i] === "done" && !seenTypes.has(step.marks))
      .map((step) => `${step.rail} · ${step.action}`);

    entries.push({
      taskId,
      title: hubTask?.title ?? taskId,
      project,
      registered: hubTask !== undefined,
      status: deriveTaskStatus(taskId, events),
      eventCount: ordered.length,
      firstTs: first.ts,
      lastTs: last.ts,
      lastEventType: last.type,
      lastSummary: last.summary,
      currentRail: last.rail,
      strandName: strand.name,
      stepsDone,
      stepsTotal: strand.steps.length,
      missingCheckpoints,
    });
  }

  // Active runs first; within each group, most-recent activity first.
  return entries.sort((a, b) => {
    const aFinished = FINISHED_STATUSES.has(a.status) ? 1 : 0;
    const bFinished = FINISHED_STATUSES.has(b.status) ? 1 : 0;
    if (aFinished !== bFinished) return aFinished - bFinished;
    return b.lastTs.localeCompare(a.lastTs);
  });
}

// ── Memory links ────────────────────────────────────────────────────────────

/** Sort weight per memory-log status — runs needing attention come first. */
const MEMORY_STATUS_ORDER: Record<MemoryLogStatus, number> = {
  missing: 0,
  pending: 1,
  logged: 2,
};

/**
 * Derive each run's Obsidian memory-logging state — one `MemoryLink` per
 * distinct `task_id` in the event log. Pure: a function of Hub state + the
 * event log, no I/O.
 *
 * This makes the "update Obsidian after major work" discipline observable: a
 * finished run with no `memory.updated` event is flagged `missing`. It is a
 * read-only signal — PulseOS never writes the vault and never emits the
 * `memory.updated` event on the operator's behalf.
 *
 * Entries are ordered missing-first (needs attention), then pending, then
 * logged; ties broken by task id.
 */
export function deriveMemoryLinks(hub: HubState, events: PulseEvent[]): MemoryLink[] {
  const byTask = new Map<string, PulseEvent[]>();
  for (const e of events) {
    const list = byTask.get(e.task_id);
    if (list) list.push(e);
    else byTask.set(e.task_id, [e]);
  }

  const links: MemoryLink[] = [];
  for (const [taskId, taskEvents] of byTask) {
    const memoryEvents = taskEvents
      .filter((e) => e.type === "memory.updated")
      .sort((a, b) => a.seq - b.seq);
    const hubTask = hub.tasks.find((t) => t.id === taskId);
    const finished = FINISHED_STATUSES.has(deriveTaskStatus(taskId, events));

    let status: MemoryLogStatus;
    if (memoryEvents.length > 0) status = "logged";
    else if (finished) status = "missing";
    else status = "pending";

    links.push({
      taskId,
      title: hubTask?.title ?? taskId,
      note: hubTask?.obsidian_note ?? null,
      memoryEventCount: memoryEvents.length,
      lastMemoryTs:
        memoryEvents.length > 0 ? memoryEvents[memoryEvents.length - 1].ts : null,
      status,
    });
  }

  return links.sort((a, b) => {
    const byStatus = MEMORY_STATUS_ORDER[a.status] - MEMORY_STATUS_ORDER[b.status];
    return byStatus !== 0 ? byStatus : a.taskId.localeCompare(b.taskId);
  });
}

// ── Advisory events ─────────────────────────────────────────────────────────

const ADVISORY_RAIL_SET: ReadonlySet<string> = new Set(ADVISORY_RAILS);

/** Whether a rail carries advisory-only events (`research` / `local-llm`). */
export function isAdvisoryRail(rail: string): boolean {
  return ADVISORY_RAIL_SET.has(rail);
}

/**
 * Pick out the advisory events — those on the `research` or `local-llm` rail —
 * newest-first. Pure.
 *
 * PulseOS *displays* these events if the operator manually emits them; it
 * never calls a research provider (ChatGPT/Gemini/Grok) or a local model
 * (Ollama). An advisory event is never a verified fact, an approval, or
 * authority to act — it is one input, shown as such.
 */
export function deriveAdvisoryEvents(events: PulseEvent[]): PulseEvent[] {
  return events.filter((e) => isAdvisoryRail(e.rail)).sort((a, b) => b.seq - a.seq);
}
