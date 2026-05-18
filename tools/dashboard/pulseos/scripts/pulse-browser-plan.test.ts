import { describe, expect, it } from "vitest";

import {
  BROWSER_ACTION_KINDS as TS_KINDS,
  BROWSER_PLAN_KEYS as TS_KEYS,
  FORBIDDEN_BROWSER_ACTIONS as TS_FORBIDDEN_ACTIONS,
  PLAN_RISKS as TS_RISKS,
  flagUrlConcern as tsFlag,
  isSafeHttpUrl as tsSafeUrl,
  validateBrowserPlan as tsValidate,
  type BrowserPlan,
} from "../lib/pulse/browser-plan";
import {
  BROWSER_ACTION_KINDS,
  BROWSER_PLAN_KEYS,
  FORBIDDEN_BROWSER_ACTIONS,
  PLAN_LOG_PATH,
  PLAN_RISKS,
  appendBrowserPlan,
  flagUrlConcern,
  isSafeHttpUrl,
  parseBrowserPlanLog,
  validateBrowserPlan,
} from "./pulse-browser-plan.mjs";

const VALID: BrowserPlan = {
  id: "plan:1",
  taskId: "task-21",
  intent: "read the public Ollama API docs",
  targetUrl: "https://github.com/ollama/ollama/blob/main/docs/api.md",
  proposedAction: "read-page",
  risk: "low",
  rationale: "one read of public docs — no auth, no form, no payment",
  approvalStatus: "unreviewed",
  createdAt: "2026-05-18T20:00:00.000Z",
};

describe("pulse-browser-plan ↔ browser-plan.ts parity (drift fails here)", () => {
  it("action kinds, keys, risks, and forbidden actions match", () => {
    expect([...BROWSER_ACTION_KINDS]).toEqual([...TS_KINDS]);
    expect([...BROWSER_PLAN_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect([...PLAN_RISKS].sort()).toEqual([...TS_RISKS].sort());
    expect([...FORBIDDEN_BROWSER_ACTIONS].sort()).toEqual([...TS_FORBIDDEN_ACTIONS].sort());
  });

  it("isSafeHttpUrl + flagUrlConcern agree with the canonical module", () => {
    for (const u of ["https://x.com", "javascript:1", "file:///x", "http://localhost"]) {
      expect(isSafeHttpUrl(u)).toBe(tsSafeUrl(u));
    }
    expect(flagUrlConcern("https://x.com/login")).toEqual(tsFlag("https://x.com/login"));
    expect(flagUrlConcern("https://x.com/docs")).toEqual(tsFlag("https://x.com/docs"));
  });

  it("validateBrowserPlan agrees on valid and forbidden plans", () => {
    const cases: unknown[] = [
      VALID,
      { ...VALID, proposedAction: "purchase" },
      { ...VALID, proposedAction: "login" },
      { ...VALID, targetUrl: "file:///x" },
      { ...VALID, exec: "x" },
      null,
    ];
    for (const c of cases) {
      expect(validateBrowserPlan(c).valid).toBe(tsValidate(c).valid);
    }
  });
});

describe("pulse-browser-plan — planning only", () => {
  it("accepts a read-only plan and rejects a mutating one", () => {
    expect(validateBrowserPlan(VALID).valid).toBe(true);
    expect(validateBrowserPlan({ ...VALID, proposedAction: "submit" }).valid).toBe(false);
  });

  it("parseBrowserPlanLog keeps valid plans and skips forbidden ones", () => {
    const log = [
      JSON.stringify(VALID),
      "junk",
      JSON.stringify({ ...VALID, id: "plan:2", proposedAction: "buy" }),
      JSON.stringify({ ...VALID, id: "plan:3" }),
    ].join("\n");
    expect(parseBrowserPlanLog(log).map((p) => p.id)).toEqual(["plan:1", "plan:3"]);
  });

  it("points the plan log at the git-ignored .pulseos dir", () => {
    expect(PLAN_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]browser-plans\.jsonl$/);
  });

  it("appendBrowserPlan refuses a path outside .pulseos/", () => {
    expect(() => appendBrowserPlan(VALID, "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
