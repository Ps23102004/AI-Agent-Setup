import { describe, expect, it } from "vitest";

import {
  DEMO_PLAN,
  DEMO_RUN_KEYS,
  DEMO_STEP_KINDS,
  FORBIDDEN_DEMO_KEYS,
  assembleDemoRun,
  parseDemoLog,
  validateDemoRun,
  type DemoRunMeta,
  type DemoStep,
} from "./demo";

const META: DemoRunMeta = {
  id: "demo:1",
  taskId: "task-23",
  title: "supervised end-to-end demo",
  startedAt: "2026-05-18T20:30:00.000Z",
};

const STEP: DemoStep = {
  seq: 0,
  kind: "task",
  label: "Define the demo task",
  phase: "Phase 1 — Hub task",
  status: "completed",
  detail: "task defined",
};

describe("the demo plan — 12 ordered steps", () => {
  it("defines exactly 12 step kinds in order", () => {
    expect(DEMO_STEP_KINDS).toHaveLength(12);
    expect(DEMO_PLAN).toHaveLength(12);
    DEMO_PLAN.forEach((p, i) => expect(p.kind).toBe(DEMO_STEP_KINDS[i]));
  });

  it("ends at the controlled-action step", () => {
    expect(DEMO_PLAN[DEMO_PLAN.length - 1].kind).toBe("safe-action");
  });
});

describe("assembleDemoRun", () => {
  it("derives an all-ran outcome when nothing is blocked", () => {
    const steps = DEMO_PLAN.map((p, i) => ({
      seq: i,
      kind: p.kind,
      label: p.label,
      phase: p.phase,
      status: "completed" as const,
      detail: "ok",
    }));
    const run = assembleDemoRun(META, steps);
    expect(run.outcome).toContain("all 12 steps ran");
    expect(validateDemoRun(run).valid).toBe(true);
  });

  it("derives a blocked outcome when a step is blocked", () => {
    const run = assembleDemoRun(META, [
      STEP,
      { ...STEP, seq: 1, kind: "safe-action", status: "blocked", detail: "kill switch engaged" },
    ]);
    expect(run.outcome).toContain("blocked");
  });
});

describe("validateDemoRun", () => {
  it("accepts a well-formed run", () => {
    expect(validateDemoRun(assembleDemoRun(META, [STEP])).valid).toBe(true);
    expect(DEMO_RUN_KEYS).toHaveLength(6);
  });

  it("rejects a forbidden push/imperative/secret key", () => {
    const run = assembleDemoRun(META, [STEP]);
    for (const key of ["push", "command", "exec", "token"]) {
      expect(validateDemoRun({ ...run, [key]: "x" }).valid).toBe(false);
    }
    expect(FORBIDDEN_DEMO_KEYS).toContain("push");
  });

  it("rejects an unknown step kind and an unknown status", () => {
    expect(
      validateDemoRun(assembleDemoRun(META, [{ ...STEP, kind: "deploy" } as unknown as DemoStep])).valid,
    ).toBe(false);
    expect(
      validateDemoRun(assembleDemoRun(META, [{ ...STEP, status: "running" } as unknown as DemoStep]))
        .valid,
    ).toBe(false);
  });

  it("rejects a non-object and a missing steps array", () => {
    expect(validateDemoRun(null).valid).toBe(false);
    expect(validateDemoRun({ ...META, outcome: "x" }).valid).toBe(false);
  });
});

describe("parseDemoLog", () => {
  it("keeps valid runs and skips junk", () => {
    const a = assembleDemoRun(META, [STEP]);
    const b = assembleDemoRun({ ...META, id: "demo:2" }, [STEP]);
    const log = [JSON.stringify(a), "junk", "", JSON.stringify(b)].join("\n");
    expect(parseDemoLog(log).map((r) => r.id)).toEqual(["demo:1", "demo:2"]);
  });
});
