import { describe, expect, it } from "vitest";

import {
  DEMO_PLAN as TS_PLAN,
  DEMO_RUN_KEYS as TS_KEYS,
  DEMO_STEP_KINDS as TS_KINDS,
  FORBIDDEN_DEMO_KEYS as TS_FORBIDDEN,
  assembleDemoRun as tsAssemble,
  validateDemoRun as tsValidate,
  type DemoRunMeta,
  type DemoStep,
} from "../lib/pulse/demo";
import {
  DEMO_LOG_PATH,
  DEMO_PLAN,
  DEMO_RUN_KEYS,
  DEMO_STEP_KINDS,
  FORBIDDEN_DEMO_KEYS,
  appendDemoRun,
  assembleDemoRun,
  parseDemoLog,
  validateDemoRun,
} from "./pulse-demo.mjs";

const META: DemoRunMeta = {
  id: "demo:1",
  taskId: "demo-23",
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

describe("pulse-demo ↔ demo.ts parity (drift fails here)", () => {
  it("step kinds, run keys, forbidden keys, and the plan match", () => {
    expect([...DEMO_STEP_KINDS]).toEqual([...TS_KINDS]);
    expect([...DEMO_RUN_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect([...FORBIDDEN_DEMO_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
    expect(DEMO_PLAN).toEqual(TS_PLAN);
  });

  it("assembleDemoRun + validateDemoRun agree with the canonical module", () => {
    const run = assembleDemoRun(META, [STEP]);
    expect(run).toEqual(tsAssemble(META, [STEP]));
    const cases: unknown[] = [run, { ...run, push: 1 }, { ...run, steps: "x" }, null];
    for (const c of cases) {
      expect(validateDemoRun(c).valid).toBe(tsValidate(c).valid);
    }
  });
});

describe("pulse-demo — the 12-step walkthrough", () => {
  it("the plan has 12 steps ending at the controlled action", () => {
    expect(DEMO_PLAN).toHaveLength(12);
    expect(DEMO_PLAN[0].kind).toBe("task");
    expect(DEMO_PLAN[11].kind).toBe("safe-action");
  });

  it("a built run validates and rejects a forbidden push key", () => {
    const run = assembleDemoRun(META, [STEP]);
    expect(validateDemoRun(run).valid).toBe(true);
    expect(validateDemoRun({ ...run, push: "origin" }).valid).toBe(false);
  });

  it("parseDemoLog keeps valid runs and skips junk", () => {
    const a = assembleDemoRun(META, [STEP]);
    const b = assembleDemoRun({ ...META, id: "demo:2" }, [STEP]);
    const log = [JSON.stringify(a), "junk", "", JSON.stringify(b)].join("\n");
    expect(parseDemoLog(log).map((r) => r.id)).toEqual(["demo:1", "demo:2"]);
  });

  it("points the demo log at the git-ignored .pulseos dir", () => {
    expect(DEMO_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]demo-runs\.jsonl$/);
  });

  it("appendDemoRun refuses a path outside .pulseos/", () => {
    expect(() => appendDemoRun(assembleDemoRun(META, [STEP]), "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
