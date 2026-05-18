import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  deriveAdvisoryEvents,
  deriveGraph,
  deriveMemoryLinks,
  deriveSessionLedger,
  deriveStrandProgress,
  deriveTaskStatus,
  isAdvisoryRail,
  mergeLiveness,
  strandForProject,
} from "./derive";
import type { HubState, PulseEvent } from "./schema";
import { parseEventLog } from "./validate";

const events = parseEventLog(
  readFileSync(new URL("./fixtures/events.jsonl", import.meta.url), "utf8"),
).events;
const hub = JSON.parse(
  readFileSync(new URL("./fixtures/hub-state.json", import.meta.url), "utf8"),
) as HubState;

const TASK = "task-2026-0517-helix-01";

/** A synthetic event — minimal valid PulseEvent with overridable fields. */
function ev(over: Partial<PulseEvent> & { seq: number }): PulseEvent {
  return {
    id: `evt-synthetic-${over.seq}`,
    ts: "2026-05-18T00:00:00Z",
    type: "agent.started",
    task_id: "task-unregistered-x",
    rail: "codex",
    summary: "synthetic event",
    severity: "info",
    payload: {},
    ...over,
  };
}

describe("deriveTaskStatus", () => {
  it("derives `done` for the completed sample task", () => {
    expect(deriveTaskStatus(TASK, events)).toBe("done");
  });

  it("derives `idle` from only task.created", () => {
    expect(deriveTaskStatus(TASK, events.filter((e) => e.type === "task.created"))).toBe("idle");
  });

  it("derives `needs-human` when approval is the last event", () => {
    const upto = events.filter((e) => e.seq <= 4);
    expect(deriveTaskStatus(TASK, upto)).toBe("needs-human");
  });

  it("derives `blocked` when a HIGH-risk gitnexus analysis is the last event", () => {
    const upto = events.filter((e) => e.seq <= 2);
    expect(deriveTaskStatus(TASK, upto)).toBe("blocked");
  });

  it("derives `reviewing` right after codex.plan.ready", () => {
    const upto = events.filter((e) => e.seq <= 3);
    expect(deriveTaskStatus(TASK, upto)).toBe("reviewing");
  });
});

describe("deriveGraph", () => {
  const graph = deriveGraph(hub, events);

  it("emits a node for every task, agent, project, and touched file", () => {
    // 1 task + 9 agents + 5 projects + 1 file
    expect(graph.nodes).toHaveLength(16);
    expect(graph.nodes.filter((n) => n.kind === "file")).toHaveLength(1);
  });

  it("centres the single task in the 800x600 viewBox", () => {
    const task = graph.nodes.find((n) => n.kind === "task");
    expect(task).toBeDefined();
    expect(task?.x).toBe(400);
    expect(task?.y).toBe(300);
  });

  it("carries the derived status onto the task node", () => {
    expect(graph.nodes.find((n) => n.kind === "task")?.status).toBe("done");
  });

  it("derives a deduped handoff edge between codex and claude", () => {
    const handoffs = graph.edges.filter((e) => e.kind === "handoff");
    expect(handoffs).toHaveLength(1);
    expect([handoffs[0].from, handoffs[0].to].sort()).toEqual(["claude", "codex"]);
  });

  it("derives a dependency edge from the task to its project", () => {
    const dep = graph.edges.find((e) => e.kind === "dependency" && e.to === "helix");
    expect(dep?.from).toBe(TASK);
  });

  it("invents no activity — no communication edges without agent.message", () => {
    expect(graph.edges.filter((e) => e.kind === "communication")).toHaveLength(0);
  });
});

describe("strands", () => {
  it("picks the Helix strand for a Helix task", () => {
    expect(strandForProject("helix").id).toBe("helix-task");
  });

  it("falls back to the AI-OS strand for an unknown project", () => {
    expect(strandForProject("nope").id).toBe("aios-feature");
  });

  it("marks every step done for the completed sample task", () => {
    const strand = strandForProject("helix");
    const states = deriveStrandProgress(strand, TASK, events);
    expect(states.every((s) => s === "done")).toBe(true);
  });

  it("marks the first unreached step `current` mid-run", () => {
    const strand = strandForProject("helix");
    const states = deriveStrandProgress(strand, TASK, events.filter((e) => e.seq <= 3));
    expect(states[0]).toBe("done"); // codex.plan.ready reached
    expect(states).toContain("current");
  });
});

describe("mergeLiveness", () => {
  it("replaces liveness for a matching agent id", () => {
    const merged = mergeLiveness(hub, { phone: { liveness: "online" } });
    expect(merged.agents.find((a) => a.id === "phone")?.liveness).toBe("online");
  });

  it("applies the provided note", () => {
    const merged = mergeLiveness(hub, {
      codex: { liveness: "online", note: "live · codex CLI on PATH" },
    });
    expect(merged.agents.find((a) => a.id === "codex")?.note).toBe("live · codex CLI on PATH");
  });

  it("leaves agents absent from the map untouched", () => {
    const merged = mergeLiveness(hub, { codex: { liveness: "offline" } });
    expect(merged.agents.find((a) => a.id === "research")).toEqual(
      hub.agents.find((a) => a.id === "research"),
    );
  });

  it("does not mutate the input hub", () => {
    const before = hub.agents.find((a) => a.id === "codex")?.liveness;
    mergeLiveness(hub, { codex: { liveness: "offline" } });
    expect(hub.agents.find((a) => a.id === "codex")?.liveness).toBe(before);
  });

  it("an empty map yields equivalent agents", () => {
    expect(mergeLiveness(hub, {}).agents).toEqual(hub.agents);
  });
});

describe("deriveSessionLedger", () => {
  it("derives one entry per distinct task_id — fixture has a single run", () => {
    const ledger = deriveSessionLedger(hub, events);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].taskId).toBe(TASK);
  });

  it("carries the registered task's Hub identity, status, and strand progress", () => {
    const [entry] = deriveSessionLedger(hub, events);
    expect(entry.registered).toBe(true);
    expect(entry.project).toBe("helix");
    expect(entry.status).toBe("done");
    expect(entry.eventCount).toBe(14);
    expect(entry.strandName).toBe("Helix Task Strand");
    expect(entry.stepsDone).toBe(entry.stepsTotal);
    expect(entry.missingCheckpoints).toEqual([]);
  });

  it("reports the most-recent event as the run's current position", () => {
    const [entry] = deriveSessionLedger(hub, events);
    expect(entry.lastEventType).toBe("task.completed");
    expect(entry.currentRail).toBe("claude");
    expect(entry.lastTs).toBe("2026-05-17T09:41:00Z");
  });

  it("still surfaces a run whose task_id is absent from the Hub registry", () => {
    const orphan = [
      ev({ seq: 0, type: "task.created", task_id: "task-orphan", rail: "claude" }),
      ev({ seq: 1, type: "claude.execution.started", task_id: "task-orphan", rail: "claude" }),
    ];
    const [entry] = deriveSessionLedger(hub, orphan);
    expect(entry.registered).toBe(false);
    expect(entry.title).toBe("task-orphan");
    expect(entry.project).toBe("unregistered");
    expect(entry.status).toBe("running");
  });

  it("flags a checkpoint whose marking event was never emitted", () => {
    // Drop the gitnexus.analysis event: the strand step is still 'done'
    // (later steps completed) but its own mark is missing from the log.
    const withGap = events.filter((e) => e.type !== "gitnexus.analysis");
    const [entry] = deriveSessionLedger(hub, withGap);
    expect(entry.missingCheckpoints).toContain("gitnexus · Impact / blast radius");
  });

  it("orders active runs ahead of finished ones", () => {
    const active = ev({ seq: 100, type: "agent.started", task_id: "task-active", rail: "codex" });
    const ledger = deriveSessionLedger(hub, [...events, active]);
    expect(ledger).toHaveLength(2);
    expect(ledger[0].taskId).toBe("task-active"); // running — sorted first
    expect(ledger[1].taskId).toBe(TASK); // done — sorted last
  });

  it("returns an empty ledger when there are no events", () => {
    expect(deriveSessionLedger(hub, [])).toEqual([]);
  });
});

describe("deriveMemoryLinks", () => {
  it("marks a run with a memory.updated event as logged, with its note", () => {
    const [link] = deriveMemoryLinks(hub, events);
    expect(link.status).toBe("logged");
    expect(link.note).toBe("04 - Project Helix/sol/Journal.md");
    expect(link.memoryEventCount).toBe(1);
    expect(link.lastMemoryTs).toBe("2026-05-17T09:40:05Z");
  });

  it("flags a finished run with no memory.updated event as missing", () => {
    const noLog = events.filter((e) => e.type !== "memory.updated");
    const [link] = deriveMemoryLinks(hub, noLog);
    expect(link.status).toBe("missing");
    expect(link.memoryEventCount).toBe(0);
    expect(link.lastMemoryTs).toBeNull();
  });

  it("treats an active, unlogged run as pending — a log is not yet expected", () => {
    const running = [
      ev({ seq: 0, type: "task.created", task_id: "task-run", rail: "claude" }),
      ev({ seq: 1, type: "claude.execution.started", task_id: "task-run", rail: "claude" }),
    ];
    const [link] = deriveMemoryLinks(hub, running);
    expect(link.status).toBe("pending");
    expect(link.note).toBeNull(); // task absent from the Hub registry
  });

  it("orders missing runs ahead of pending, and pending ahead of logged", () => {
    const missing = ev({
      seq: 50,
      type: "task.completed",
      task_id: "task-missing",
      rail: "claude",
      payload: { result: "done" },
    });
    const pending = ev({ seq: 60, type: "agent.started", task_id: "task-pending", rail: "codex" });
    const links = deriveMemoryLinks(hub, [...events, missing, pending]);
    expect(links.map((l) => l.status)).toEqual(["missing", "pending", "logged"]);
  });

  it("counts every memory.updated event for a task", () => {
    const twice = [
      ev({ seq: 0, type: "memory.updated", task_id: "task-m", rail: "memory" }),
      ev({ seq: 1, type: "memory.updated", task_id: "task-m", rail: "memory" }),
    ];
    const [link] = deriveMemoryLinks(hub, twice);
    expect(link.status).toBe("logged");
    expect(link.memoryEventCount).toBe(2);
  });

  it("returns no links when there are no events", () => {
    expect(deriveMemoryLinks(hub, [])).toEqual([]);
  });
});

describe("deriveAdvisoryEvents / isAdvisoryRail", () => {
  it("classifies the research and local-llm rails as advisory", () => {
    expect(isAdvisoryRail("research")).toBe(true);
    expect(isAdvisoryRail("local-llm")).toBe(true);
  });

  it("classifies operator and tool rails as not advisory", () => {
    for (const rail of ["codex", "claude", "gitnexus", "memory", "validation", "dashboard"]) {
      expect(isAdvisoryRail(rail)).toBe(false);
    }
  });

  it("finds no advisory events in the fixture", () => {
    expect(deriveAdvisoryEvents(events)).toEqual([]);
  });

  it("returns research and local-llm events newest-first, excluding other rails", () => {
    const mixed = [
      ev({ seq: 0, type: "agent.message", task_id: "t", rail: "research" }),
      ev({ seq: 1, type: "claude.execution.started", task_id: "t", rail: "claude" }),
      ev({ seq: 2, type: "agent.message", task_id: "t", rail: "local-llm" }),
    ];
    expect(deriveAdvisoryEvents(mixed).map((e) => e.rail)).toEqual(["local-llm", "research"]);
  });
});
