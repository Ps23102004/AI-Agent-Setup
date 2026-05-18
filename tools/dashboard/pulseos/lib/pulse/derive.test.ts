import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  deriveGraph,
  deriveStrandProgress,
  deriveTaskStatus,
  mergeLiveness,
  strandForProject,
} from "./derive";
import type { HubState } from "./schema";
import { parseEventLog } from "./validate";

const events = parseEventLog(
  readFileSync(new URL("./fixtures/events.jsonl", import.meta.url), "utf8"),
).events;
const hub = JSON.parse(
  readFileSync(new URL("./fixtures/hub-state.json", import.meta.url), "utf8"),
) as HubState;

const TASK = "task-2026-0517-helix-01";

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
