import { describe, expect, it } from "vitest";

import { COUNCIL_TASK_KINDS } from "../lib/pulse/council";
import {
  COUNCIL_ROLES as TS_ROLES,
  planRun as tsPlanRun,
  railExecutionMode as tsRailMode,
  summarizePlan as tsSummarize,
} from "../lib/pulse/council-runtime";
import { PROMPT_CHARS_MAX } from "../lib/pulse/model-adapter";
import {
  COUNCIL_ROLES,
  buildStepPrompt,
  planRun,
  railExecutionMode,
  summarizePlan,
} from "./pulse-council-run.mjs";

describe("pulse-council-run ↔ council-runtime.ts parity (drift fails here)", () => {
  it("COUNCIL_ROLES matches the canonical module", () => {
    expect(COUNCIL_ROLES).toEqual(TS_ROLES);
  });

  it("railExecutionMode agrees on every council rail", () => {
    for (const rail of Object.keys(TS_ROLES)) {
      expect(railExecutionMode(rail)).toBe(tsRailMode(rail));
    }
  });

  it("planRun + summarizePlan agree on every task kind", () => {
    for (const kind of COUNCIL_TASK_KINDS) {
      expect(planRun(kind)).toEqual(tsPlanRun(kind));
      expect(summarizePlan(planRun(kind))).toEqual(tsSummarize(tsPlanRun(kind)));
    }
  });
});

describe("pulse-council-run — planning + prompt building", () => {
  it("plans the coding route local-auto → operator → operator", () => {
    expect(planRun("coding").map((s) => s.mode)).toEqual([
      "local-auto",
      "operator-review",
      "operator-review",
    ]);
  });

  it("the debugging route has a local-auto critique step first", () => {
    const plan = planRun("debugging");
    expect(plan[0].mode).toBe("local-auto");
    expect(plan[0].rail).toBe("deepseek");
  });

  it("buildStepPrompt stays within the tiny-prompt budget", () => {
    const prompt = buildStepPrompt(
      "Draft the coding solution",
      "x".repeat(400),
      "y".repeat(400),
    );
    expect(prompt.length).toBeLessThanOrEqual(PROMPT_CHARS_MAX);
    expect(prompt).toContain("Advisory only");
  });

  it("every task kind plans a non-empty ordered step list", () => {
    for (const kind of COUNCIL_TASK_KINDS) {
      const plan = planRun(kind);
      expect(plan.length).toBeGreaterThan(0);
      plan.forEach((step, i) => expect(step.stepIndex).toBe(i));
    }
  });
});
