import { describe, expect, it } from "vitest";

import * as councilModule from "./council";
import {
  CODEX_VERDICTS,
  COUNCIL_EVENT_TYPES,
  COUNCIL_RAILS,
  COUNCIL_RAIL_INFO,
  COUNCIL_TASK_KINDS,
  FORBIDDEN_COUNCIL_KEYS,
  LOCAL_RAILS,
  ROUTING_MATRIX,
  WEAKNESS_KINDS,
  deriveCouncilTimeline,
  isLocalRail,
  parseCouncilLog,
  routeFor,
  validateCouncilRun,
  validateLocalModelFeedback,
  type CouncilRun,
  type LocalModelFeedback,
} from "./council";
import { PULSE_EVENT_TYPES } from "./schema";
import { validateEvent } from "./validate";

/** A well-formed, finalized CouncilRun with overridable fields. */
function run(overrides: Partial<CouncilRun> = {}): CouncilRun {
  return {
    id: "council-1",
    taskId: "task-x",
    kind: "coding",
    title: "Add the transport layer",
    requestedAt: "2026-05-18T10:00:00Z",
    status: "finalized",
    turns: [
      {
        rail: "qwen",
        role: "Draft the coding solution",
        stage: "draft",
        outputSummary: "drafted a transport interface",
        verdict: "improved",
        reviewedBy: "claude",
        notes: "tightened the dry-run guard",
      },
      {
        rail: "codex",
        role: "Final review",
        stage: "review",
        outputSummary: "reviewed the diff",
        verdict: "accepted",
        reviewedBy: "codex",
        notes: "approved",
      },
    ],
    codexVerdict: "approved",
    finalDecision: "merged after Codex approval",
    feedbackNotes: "qwen missed the inbound guard",
    ...overrides,
  };
}

/** A well-formed LocalModelFeedback with overridable fields. */
function feedback(overrides: Partial<LocalModelFeedback> = {}): LocalModelFeedback {
  return {
    id: "fb-1",
    runId: "council-1",
    rail: "qwen",
    taskKind: "coding",
    promptSummary: "draft a notification transport",
    responseSummary: "produced a transport with a send method",
    reviewer: "claude",
    weaknesses: ["weak-pattern", "missing-context"],
    detail: "added a send() method — violated the dry-run-only boundary",
    betterPattern: "prime the prompt with the no-send structural rule",
    retryRecommended: true,
    reviewNotes: "retried with the boundary context — succeeded",
    createdAt: "2026-05-18T10:30:00Z",
    ...overrides,
  };
}

describe("council vocabularies — separate from the PulseEvent schema", () => {
  it("defines 14 rails, 6 event types, 9 task kinds", () => {
    expect(COUNCIL_RAILS).toHaveLength(14);
    expect(COUNCIL_EVENT_TYPES).toHaveLength(6);
    expect(COUNCIL_TASK_KINDS).toHaveLength(9);
  });

  it("the 6 council event types are DISJOINT from the 15 PulseEvent types", () => {
    const pulse = new Set<string>(PULSE_EVENT_TYPES);
    for (const t of COUNCIL_EVENT_TYPES) {
      expect(pulse.has(t)).toBe(false);
    }
  });

  it("the PulseEvent validator REJECTS a council event type", () => {
    for (const type of COUNCIL_EVENT_TYPES) {
      const result = validateEvent({
        id: "e1",
        seq: 1,
        ts: "2026-05-18T10:00:00Z",
        type,
        task_id: "task-x",
        rail: "codex",
        summary: "should be rejected",
        severity: "info",
        payload: {},
      });
      expect(result.valid).toBe(false);
    }
  });

  it("every rail has tier + role + availability metadata", () => {
    for (const rail of COUNCIL_RAILS) {
      const info = COUNCIL_RAIL_INFO[rail];
      expect(info.rail).toBe(rail);
      expect(info.role.length).toBeGreaterThan(0);
      expect(["available", "local-available", "env-configured", "planned"]).toContain(
        info.availability,
      );
    }
  });

  it("reflects the audited environment — local models installed, web keys env-configured", () => {
    // Seven local Ollama models are installed (audited 2026-05-18).
    expect(COUNCIL_RAIL_INFO.qwen.availability).toBe("local-available");
    expect(COUNCIL_RAIL_INFO.deepseek.availability).toBe("local-available");
    expect(COUNCIL_RAIL_INFO.gemma.availability).toBe("local-available");
    expect(COUNCIL_RAIL_INFO.gptoss.availability).toBe("local-available");
    expect(COUNCIL_RAIL_INFO.nomic.availability).toBe("local-available");
    // Web provider API keys are set — env-configured, not live-connected.
    expect(COUNCIL_RAIL_INFO.chatgpt.availability).toBe("env-configured");
    expect(COUNCIL_RAIL_INFO.gemini.availability).toBe("env-configured");
    expect(COUNCIL_RAIL_INFO.grok.availability).toBe("env-configured");
    expect(COUNCIL_RAIL_INFO.codex.availability).toBe("available");
    // GLM was newly registered (2026-07-02) with no API key set yet.
    expect(COUNCIL_RAIL_INFO.glm.availability).toBe("planned");
  });
});

describe("routing matrix — declarative metadata, not dispatch", () => {
  it("covers all 9 task kinds with the expected review order", () => {
    for (const kind of COUNCIL_TASK_KINDS) {
      expect(routeFor(kind).length).toBeGreaterThan(0);
    }
    // coding: Qwen draft -> Claude execute -> Codex review.
    expect(routeFor("coding").map((s) => s.rails[0])).toEqual(["qwen", "claude", "codex"]);
    expect(routeFor("quick-coding").map((s) => s.rails[0])).toEqual(["qwen", "claude"]);
    expect(routeFor("debugging").map((s) => s.rails[0])).toEqual([
      "deepseek",
      "claude",
      "codex",
    ]);
    expect(routeFor("synthesis").map((s) => s.rails[0])).toEqual(["gemma", "claude"]);
    expect(routeFor("summarization").map((s) => s.rails[0])).toEqual(["gemma", "claude"]);
    expect(routeFor("memory").map((s) => s.rails[0])).toEqual(["nomic", "obsidian"]);
    expect(routeFor("repo").map((s) => s.rails[0])).toEqual([
      "gitnexus",
      "qwen",
      "claude",
      "codex",
    ]);
  });

  it("debugging early-step lists DeepSeek and GPT-OSS as alternatives", () => {
    expect(ROUTING_MATRIX.debugging[0].rails).toEqual(["deepseek", "gptoss"]);
    expect(ROUTING_MATRIX.synthesis[0].rails).toEqual(["gemma", "gptoss"]);
  });

  it("the memory route is a retrieval lane — no codex review step", () => {
    const memory = routeFor("memory");
    expect(memory.flatMap((s) => s.rails)).not.toContain("codex");
    expect(memory.flatMap((s) => s.rails)).not.toContain("claude");
  });

  it("every coding/debugging/repo path ends with a codex review step", () => {
    for (const kind of ["coding", "debugging", "repo"] as const) {
      const last = routeFor(kind).at(-1);
      expect(last?.rails).toContain("codex");
      expect(last?.stage).toBe("review");
    }
  });

  it("research allows the three web models as alternatives", () => {
    expect(ROUTING_MATRIX.research[0].rails).toEqual(["gemini", "grok", "chatgpt"]);
  });

  it("is plain data — no function values, nothing executable", () => {
    for (const steps of Object.values(ROUTING_MATRIX)) {
      for (const step of steps) {
        expect(typeof step).toBe("object");
        for (const v of Object.values(step)) {
          expect(typeof v).not.toBe("function");
        }
      }
    }
  });
});

describe("deriveCouncilTimeline — read-only display", () => {
  it("emits the 6 event types in lifecycle order", () => {
    const timeline = deriveCouncilTimeline(run());
    expect(timeline[0].type).toBe("council.requested");
    expect(timeline.at(-1)?.type).toBe("council.finalized");
    const types = new Set(timeline.map((e) => e.type));
    expect(types.has("council.model.started")).toBe(true);
    expect(types.has("council.model.responded")).toBe(true);
    expect(types.has("council.model.reviewed")).toBe(true);
    expect(types.has("council.feedback.generated")).toBe(true);
  });

  it("seq is a strictly increasing 0-based sequence", () => {
    const timeline = deriveCouncilTimeline(run());
    timeline.forEach((e, i) => expect(e.seq).toBe(i));
  });

  it("a non-finalized run with no feedback emits no finalize/feedback event", () => {
    const timeline = deriveCouncilTimeline(
      run({ status: "in-progress", feedbackNotes: "" }),
    );
    const types = new Set(timeline.map((e) => e.type));
    expect(types.has("council.finalized")).toBe(false);
    expect(types.has("council.feedback.generated")).toBe(false);
  });

  it("is deterministic — only timeline events, no side channel", () => {
    expect(deriveCouncilTimeline(run())).toEqual(deriveCouncilTimeline(run()));
  });
});

describe("validateCouncilRun — shape, guards, finalization gate", () => {
  it("accepts a well-formed finalized run", () => {
    expect(validateCouncilRun(run()).valid).toBe(true);
  });

  it("rejects every forbidden imperative/dispatch/authority key", () => {
    for (const key of FORBIDDEN_COUNCIL_KEYS) {
      expect(validateCouncilRun({ ...run(), [key]: "x" }).valid).toBe(false);
    }
  });

  it("rejects a forbidden key nested in a turn", () => {
    const bad = run();
    bad.turns = [{ ...bad.turns[0], exec: "rm -rf" } as never];
    expect(validateCouncilRun(bad).valid).toBe(false);
  });

  it("rejects an unknown rail, kind, status, and verdict", () => {
    expect(validateCouncilRun({ ...run(), kind: "wishful" }).valid).toBe(false);
    expect(validateCouncilRun({ ...run(), status: "shipped" }).valid).toBe(false);
    expect(validateCouncilRun({ ...run(), codexVerdict: "maybe" }).valid).toBe(false);
  });

  it("finalization REQUIRES review metadata — codexVerdict cannot stay pending", () => {
    const result = validateCouncilRun(run({ codexVerdict: "pending" }));
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.some((e) => /codexVerdict.*pending/i.test(e))).toBe(true);
    }
  });

  it("finalization REQUIRES a turn reviewed by claude or codex", () => {
    const unreviewed = run({
      turns: [
        {
          rail: "qwen",
          role: "Draft",
          stage: "draft",
          outputSummary: "drafted",
          verdict: "pending",
          reviewedBy: null,
          notes: "",
        },
      ],
    });
    const result = validateCouncilRun(unreviewed);
    expect(result.valid).toBe(false);
    if (!result.valid) {
      expect(result.errors.some((e) => /review trust boundary/i.test(e))).toBe(true);
    }
  });

  it("an in-progress run does NOT need finalization metadata", () => {
    expect(
      validateCouncilRun(
        run({ status: "in-progress", codexVerdict: "pending", finalDecision: "" }),
      ).valid,
    ).toBe(true);
  });
});

describe("validateLocalModelFeedback — the feedback loop", () => {
  it("accepts a well-formed feedback record", () => {
    expect(validateLocalModelFeedback(feedback()).valid).toBe(true);
  });

  it("validates all four weakness categories", () => {
    for (const w of WEAKNESS_KINDS) {
      expect(validateLocalModelFeedback(feedback({ weaknesses: [w] })).valid).toBe(true);
    }
    expect(validateLocalModelFeedback(feedback({ weaknesses: ["bad-vibes"] as never })).valid).toBe(
      false,
    );
  });

  it("rejects a non-local rail — the loop tracks local models only", () => {
    expect(validateLocalModelFeedback(feedback({ rail: "codex" })).valid).toBe(false);
    expect(validateLocalModelFeedback(feedback({ rail: "claude" })).valid).toBe(false);
  });

  it("retryRecommended must be a boolean flag — advisory only", () => {
    expect(validateLocalModelFeedback(feedback({ retryRecommended: "yes" as never })).valid).toBe(
      false,
    );
  });

  it("rejects forbidden imperative keys on a feedback record", () => {
    expect(validateLocalModelFeedback({ ...feedback(), dispatch: "x" }).valid).toBe(false);
  });

  it("isLocalRail recognises the feedback-tracked local rails — not nomic", () => {
    expect(LOCAL_RAILS.every((r) => isLocalRail(r))).toBe(true);
    expect(isLocalRail("qwen")).toBe(true);
    expect(isLocalRail("gptoss")).toBe(true);
    // nomic is a local rail, but it produces embeddings — the feedback loop
    // tracks reviewable deliberation output only.
    expect(isLocalRail("nomic")).toBe(false);
    expect(isLocalRail("codex")).toBe(false);
  });
});

describe("parseCouncilLog — lenient, validating reader", () => {
  it("keeps valid runs and drops malformed / invalid lines", () => {
    const text = [
      JSON.stringify(run()),
      "{ not json",
      JSON.stringify({ id: "bad", status: "finalized" }),
      JSON.stringify(run({ id: "council-2" })),
    ].join("\n");
    const runs = parseCouncilLog(text);
    expect(runs.map((r) => r.id)).toEqual(["council-1", "council-2"]);
  });
});

describe("structural safety — no executor surface", () => {
  it("exports no model-call / dispatch / execution function", () => {
    for (const name of Object.keys(councilModule)) {
      expect(name.toLowerCase()).not.toMatch(
        /dispatch|invoke|spawn|execrun|callmodel|sendto|trigger/,
      );
    }
  });

  it("CODEX_VERDICTS is the trust boundary — approved/blocked/pending only", () => {
    expect([...CODEX_VERDICTS].sort()).toEqual(["approved", "blocked", "pending"]);
  });
});
