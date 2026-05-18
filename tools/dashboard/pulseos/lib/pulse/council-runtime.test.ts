import { describe, expect, it } from "vitest";

import { COUNCIL_RAILS, COUNCIL_TASK_KINDS, validateCouncilRun, type CouncilModelTurn } from "./council";
import {
  COUNCIL_ROLES,
  assembleCouncilRun,
  isAutoInvokable,
  pendingReviewSteps,
  planRun,
  railExecutionMode,
  summarizePlan,
  summarizeRun,
  type CouncilRunMeta,
} from "./council-runtime";

const META: CouncilRunMeta = {
  id: "run:16-test",
  taskId: "task-16",
  kind: "coding",
  title: "a coding task",
  requestedAt: "2026-05-18T18:30:00.000Z",
};

const REVIEWED_TURN: CouncilModelTurn = {
  rail: "qwen",
  role: "Draft the coding solution",
  stage: "draft",
  outputSummary: "drafted a change",
  verdict: "accepted",
  reviewedBy: "claude",
  notes: "verified against the repo",
};

const PENDING_TURN: CouncilModelTurn = {
  rail: "codex",
  role: "Final review",
  stage: "review",
  outputSummary: "pending — operator review step",
  verdict: "pending",
  reviewedBy: null,
  notes: "",
};

describe("COUNCIL_ROLES — every rail has a role", () => {
  it("covers all 13 council rails", () => {
    for (const rail of COUNCIL_RAILS) {
      expect(typeof COUNCIL_ROLES[rail]).toBe("string");
      expect(COUNCIL_ROLES[rail].length).toBeGreaterThan(0);
    }
  });
});

describe("railExecutionMode — which lane a rail's step runs on", () => {
  it("classifies the 4 local adapter rails as local-auto", () => {
    for (const rail of ["qwen", "deepseek", "gemma", "gptoss"] as const) {
      expect(railExecutionMode(rail)).toBe("local-auto");
      expect(isAutoInvokable(rail)).toBe(true);
    }
  });

  it("classifies Claude and Codex as operator-review — never auto-dispatched", () => {
    expect(railExecutionMode("claude")).toBe("operator-review");
    expect(railExecutionMode("codex")).toBe("operator-review");
    expect(isAutoInvokable("claude")).toBe(false);
    expect(isAutoInvokable("codex")).toBe(false);
  });

  it("classifies the web rails as web-gated and infra rails as infra", () => {
    for (const rail of ["chatgpt", "gemini", "grok"] as const) {
      expect(railExecutionMode(rail)).toBe("web-gated");
    }
    for (const rail of ["gitnexus", "obsidian", "nomic", "phone"] as const) {
      expect(railExecutionMode(rail)).toBe("infra");
    }
  });
});

describe("planRun — expanding the routing matrix", () => {
  it("plans every task kind into an ordered step list", () => {
    for (const kind of COUNCIL_TASK_KINDS) {
      const plan = planRun(kind);
      expect(plan.length).toBeGreaterThan(0);
      plan.forEach((step, i) => {
        expect(step.stepIndex).toBe(i);
        expect(COUNCIL_RAILS).toContain(step.rail);
        expect(step.mode).toBe(railExecutionMode(step.rail));
      });
    }
  });

  it("plans the coding route as draft(local) → execute(operator) → review(operator)", () => {
    const plan = planRun("coding");
    expect(plan.map((s) => s.mode)).toEqual([
      "local-auto",
      "operator-review",
      "operator-review",
    ]);
  });

  it("summarizePlan counts steps per lane", () => {
    const s = summarizePlan(planRun("coding"));
    expect(s.total).toBe(3);
    expect(s.localAuto).toBe(1);
    expect(s.operatorReview).toBe(2);
  });
});

describe("assembleCouncilRun — building an in-progress run", () => {
  it("produces a 'requested' run when there are no turns", () => {
    const run = assembleCouncilRun(META, []);
    expect(run.status).toBe("requested");
    expect(run.codexVerdict).toBe("pending");
  });

  it("produces an 'in-progress' run — never 'finalized'", () => {
    const run = assembleCouncilRun(META, [REVIEWED_TURN, PENDING_TURN]);
    expect(run.status).toBe("in-progress");
    expect(run.codexVerdict).toBe("pending");
    expect(run.finalDecision).toBe("");
  });

  it("an executor-built run is a valid CouncilRun the dashboard can display", () => {
    const run = assembleCouncilRun(META, [REVIEWED_TURN, PENDING_TURN]);
    expect(validateCouncilRun(run).valid).toBe(true);
  });

  it("an executor-built run can never pass the finalization gate on its own", () => {
    const run = assembleCouncilRun(META, [REVIEWED_TURN, PENDING_TURN]);
    // Forcing 'finalized' without review metadata must be rejected.
    expect(validateCouncilRun({ ...run, status: "finalized" }).valid).toBe(false);
  });
});

describe("pendingReviewSteps + summarizeRun", () => {
  it("lists the turns still awaiting operator review", () => {
    const run = assembleCouncilRun(META, [REVIEWED_TURN, PENDING_TURN]);
    expect(pendingReviewSteps(run).map((t) => t.rail)).toEqual(["codex"]);
  });

  it("summarizeRun reports turn + review counts", () => {
    const run = assembleCouncilRun(META, [REVIEWED_TURN, PENDING_TURN]);
    expect(summarizeRun(run)).toContain("2 turns");
    expect(summarizeRun(run)).toContain("1 reviewed");
  });
});
