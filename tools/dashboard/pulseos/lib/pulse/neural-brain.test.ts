import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  BRAIN_VIEWBOX,
  brainNode,
  deriveBrainGraph,
  summarizeBrainGraph,
  type BrainActivity,
} from "./neural-brain";

const ZERO: BrainActivity = {
  modelInvocations: 0,
  councilRuns: 0,
  phoneSends: 0,
  controlResults: 0,
  approvalGrants: 0,
  feedback: 0,
  webCalls: 0,
  memoryItems: 0,
};

const POP: BrainActivity = {
  modelInvocations: 2,
  councilRuns: 1,
  phoneSends: 1,
  controlResults: 1,
  approvalGrants: 1,
  feedback: 1,
  webCalls: 1,
  memoryItems: 10,
};

describe("deriveBrainGraph — the graph foundation", () => {
  it("builds 11 nodes (core + 8 tentacles + 2 gates) and 15 edges", () => {
    const g = deriveBrainGraph(ZERO);
    expect(g.nodes).toHaveLength(11);
    expect(g.edges).toHaveLength(15);
    expect(g.nodes.filter((n) => n.kind === "core")).toHaveLength(1);
    expect(g.nodes.filter((n) => n.kind === "gate")).toHaveLength(2);
    expect(g.nodes.filter((n) => n.kind === "tentacle")).toHaveLength(8);
  });

  it("is deterministic — the same activity yields an identical graph", () => {
    expect(deriveBrainGraph(POP)).toEqual(deriveBrainGraph(POP));
  });

  it("lays every node out inside the 0–100 viewbox", () => {
    for (const n of deriveBrainGraph(POP).nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(BRAIN_VIEWBOX);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(BRAIN_VIEWBOX);
    }
  });
});

describe("the honesty rule — no fake live state", () => {
  it("with zero activity, only the inherently-live nodes are live", () => {
    const g = deriveBrainGraph(ZERO);
    const live = g.nodes.filter((n) => n.live).map((n) => n.id).sort();
    expect(live).toEqual(["core", "visualizer"]);
  });

  it("with zero activity, only the inherent edge flows", () => {
    const g = deriveBrainGraph(ZERO);
    expect(g.edges.filter((e) => e.flowing)).toHaveLength(1);
    expect(g.summary.flowing).toBe(1);
  });

  it("the researcher node is simulated and never flows — gated web rails", () => {
    const g = deriveBrainGraph(POP);
    const researcher = brainNode(g, "researcher");
    expect(researcher?.capability).toBe("simulated");
    expect(researcher?.live).toBe(false);
    expect(researcher?.activity).toBe(0);
    for (const e of g.edges.filter((e) => e.from === "researcher" || e.to === "researcher")) {
      expect(e.flowing).toBe(false);
    }
  });

  it("derives each pulse from its real backing count", () => {
    const g = deriveBrainGraph(POP);
    const edge = (from: string, to: string) => g.edges.find((e) => e.from === from && e.to === to);
    // model-call pulses — backed by modelInvocations / webCalls.
    expect(edge("core", "coder")?.kind).toBe("model-call");
    expect(edge("core", "coder")?.flowing).toBe(true);
    // memory-retrieval pulse — backed by the Phase 22 index size.
    expect(edge("core", "memory")?.kind).toBe("memory");
    expect(edge("core", "memory")?.flowing).toBe(true);
    // the Phase 24 feedback loop — backed by feedback records.
    expect(edge("critic", "planner")?.kind).toBe("feedback");
    expect(edge("critic", "planner")?.flowing).toBe(true);
    // the approval / action safety gates.
    expect(edge("core", "approval-gate")?.kind).toBe("gate");
    expect(edge("action-gate", "validator")?.flowing).toBe(true);
  });

  it("a pulse goes idle the moment its backing count is zero", () => {
    const noFeedback = deriveBrainGraph({ ...POP, feedback: 0 });
    const fb = noFeedback.edges.find((e) => e.from === "critic" && e.to === "planner");
    expect(fb?.flowing).toBe(false);
    const noModels = deriveBrainGraph({ ...POP, modelInvocations: 0, webCalls: 0 });
    expect(noModels.edges.find((e) => e.from === "core" && e.to === "coder")?.flowing).toBe(false);
  });

  it("summarizeBrainGraph reports the honest counts", () => {
    const g = deriveBrainGraph(ZERO);
    expect(g.summary.nodes).toBe(11);
    expect(g.summary.simulated).toBe(1);
    expect(g.summary.real).toBe(10);
    expect(summarizeBrainGraph(g)).toContain("11 nodes");
  });
});

describe("payload compatibility + the commandless boundary", () => {
  it("accepts a BrainActivity built straight from Observer-payload counts", () => {
    // Zero-length payloads (no records yet) must still derive a valid graph.
    const g = deriveBrainGraph(ZERO);
    expect(g.nodes.length).toBeGreaterThan(0);
    expect(g.edges.every((e) => brainNode(g, e.from) && brainNode(g, e.to))).toBe(true);
  });

  it("neural-brain.ts imports nothing from actions / approvals / action-gateway", () => {
    const src = readFileSync(join(__dirname, "neural-brain.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']\.\/actions["']/);
    expect(src).not.toMatch(/from\s+["']\.\/approvals["']/);
    expect(src).not.toMatch(/from\s+["']\.\/action-gateway["']/);
  });

  it("the NeuralBrain component is commandless — no action controls", () => {
    const src = readFileSync(
      join(__dirname, "..", "..", "components", "observer", "neural-brain.tsx"),
      "utf8",
    );
    // No clickable dispatch, no buttons, no inputs, no network calls, no
    // mutable client state. (Matches code patterns, not prose.)
    expect(src).not.toMatch(/onClick/);
    expect(src).not.toMatch(/<button/i);
    expect(src).not.toMatch(/<input/i);
    expect(src).not.toMatch(/\bfetch\s*\(/);
    expect(src).not.toMatch(/\bdispatch\s*\(/);
    expect(src).not.toMatch(/\buse(State|Reducer|Effect)\s*\(/);
  });
});
