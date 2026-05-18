import { describe, expect, it } from "vitest";

import { COUNCIL_TASK_KINDS, LOCAL_RAILS as TS_LOCAL_RAILS, WEAKNESS_KINDS as TS_WEAKNESS } from "../lib/pulse/council";
import {
  COUNCIL_ROLES as TS_ROLES,
  planRun as tsPlanRun,
  railExecutionMode as tsRailMode,
  summarizePlan as tsSummarize,
} from "../lib/pulse/council-runtime";
import {
  FEEDBACK_RECORD_KEYS as TS_FEEDBACK_KEYS,
  FORBIDDEN_FEEDBACK_KEYS as TS_FORBIDDEN_FEEDBACK,
  buildFeedbackRecord as tsBuildFeedback,
  parseFeedbackLog as tsParseFeedback,
  searchFeedback as tsSearchFeedback,
  summarizeFeedback as tsSummarizeFeedback,
  validateFeedbackRecord as tsValidateFeedback,
  type FeedbackInput,
} from "../lib/pulse/feedback";
import { PROMPT_CHARS_MAX } from "../lib/pulse/model-adapter";
import {
  COUNCIL_ROLES,
  FEEDBACK_LOG_PATH,
  FEEDBACK_RECORD_KEYS,
  FORBIDDEN_FEEDBACK_KEYS,
  LOCAL_RAILS,
  WEAKNESS_KINDS,
  buildFeedbackRecord,
  buildStepPrompt,
  parseFeedbackLog,
  planRun,
  railExecutionMode,
  searchFeedback,
  summarizeFeedback,
  summarizePlan,
  validateFeedbackRecord,
} from "./pulse-council-run.mjs";

const FB_INPUT: FeedbackInput = {
  runId: "run:coding:1",
  rail: "qwen",
  taskKind: "coding",
  promptSummary: "draft a refactor of the auth module",
  responseSummary: "dropped the null guard",
  reviewer: "claude",
  weaknesses: ["missing-context"],
  detail: "removed the existing guard clause it never saw",
  betterPattern: "prime with the call site",
  retryRecommended: true,
  reviewNotes: "needs the surrounding function",
};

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

describe("pulse-council-run ↔ feedback.ts parity (Phase 24 — drift fails here)", () => {
  it("feedback key sets + rail/weakness vocabularies match the canonical modules", () => {
    expect([...FEEDBACK_RECORD_KEYS].sort()).toEqual([...TS_FEEDBACK_KEYS].sort());
    expect([...FORBIDDEN_FEEDBACK_KEYS].sort()).toEqual([...TS_FORBIDDEN_FEEDBACK].sort());
    expect([...LOCAL_RAILS].sort()).toEqual([...TS_LOCAL_RAILS].sort());
    expect([...WEAKNESS_KINDS].sort()).toEqual([...TS_WEAKNESS].sort());
  });

  it("buildFeedbackRecord agrees with the canonical module", () => {
    expect(buildFeedbackRecord(FB_INPUT, "fb:qwen:1", "2026-05-18T19:00:00.000Z")).toEqual(
      tsBuildFeedback(FB_INPUT, "fb:qwen:1", "2026-05-18T19:00:00.000Z"),
    );
  });

  it("validateFeedbackRecord agrees on valid + invalid records", () => {
    const ok = buildFeedbackRecord(FB_INPUT, "fb:qwen:1", "2026-05-18T19:00:00.000Z");
    for (const candidate of [
      ok,
      { ...ok, dispatch: "go" },
      { ...ok, rail: "claude" },
      { ...ok, runId: "" },
      { ...ok, retryRecommended: "yes" },
    ]) {
      expect(validateFeedbackRecord(candidate).valid).toBe(tsValidateFeedback(candidate).valid);
    }
  });

  it("parseFeedbackLog + summarizeFeedback + searchFeedback agree", () => {
    const ok = buildFeedbackRecord(FB_INPUT, "fb:qwen:1", "2026-05-18T19:00:00.000Z");
    const log = [JSON.stringify(ok), "junk", JSON.stringify({ ...ok, dispatch: "x" })].join("\n");
    expect(parseFeedbackLog(log)).toEqual(tsParseFeedback(log));
    expect(summarizeFeedback([ok])).toEqual(tsSummarizeFeedback([ok]));
    expect(searchFeedback("guard clause", [ok], 5)).toEqual(tsSearchFeedback("guard clause", [ok], 5));
  });
});

describe("pulse-council-run — Phase 24 feedback CLI helpers", () => {
  it("points the feedback log at the git-ignored .pulseos dir", () => {
    expect(FEEDBACK_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]feedback-log\.jsonl$/);
  });

  it("a built feedback record is advisory — retryRecommended is a plain boolean", () => {
    const r = buildFeedbackRecord(FB_INPUT, "fb:qwen:1", "2026-05-18T19:00:00.000Z");
    expect(typeof r.retryRecommended).toBe("boolean");
    expect(validateFeedbackRecord(r).valid).toBe(true);
  });

  it("rejects a feedback record carrying a retry/dispatch/approval key", () => {
    const r = buildFeedbackRecord(FB_INPUT, "fb:qwen:1", "2026-05-18T19:00:00.000Z");
    for (const key of ["retry", "retryNow", "dispatch", "approval", "execute"]) {
      expect(validateFeedbackRecord({ ...r, [key]: "x" }).valid).toBe(false);
    }
  });
});
