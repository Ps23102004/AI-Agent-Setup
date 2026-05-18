import { describe, expect, it } from "vitest";

import {
  BROWSER_ACTION_KINDS,
  FORBIDDEN_BROWSER_ACTIONS,
  flagUrlConcern,
  isSafeHttpUrl,
  parseBrowserPlanLog,
  validateBrowserPlan,
  type BrowserPlan,
} from "./browser-plan";

const VALID: BrowserPlan = {
  id: "plan:1",
  taskId: "task-21",
  intent: "check the documented timeout for the Ollama generate API",
  targetUrl: "https://github.com/ollama/ollama/blob/main/docs/api.md",
  proposedAction: "read-page",
  risk: "low",
  rationale: "a single read of public docs — no auth, no form, no payment",
  approvalStatus: "unreviewed",
  createdAt: "2026-05-18T20:00:00.000Z",
};

describe("read-only action kinds", () => {
  it("allows exactly the 4 read-only kinds", () => {
    expect([...BROWSER_ACTION_KINDS]).toEqual([
      "navigate",
      "read-page",
      "screenshot",
      "extract-text",
    ]);
  });
});

describe("isSafeHttpUrl", () => {
  it("accepts http and https URLs", () => {
    expect(isSafeHttpUrl("https://example.com/page")).toBe(true);
    expect(isSafeHttpUrl("http://localhost:3000")).toBe(true);
  });

  it("rejects javascript:, file:, data: and bare strings", () => {
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,x")).toBe(false);
    expect(isSafeHttpUrl("example.com")).toBe(false);
  });
});

describe("flagUrlConcern — advisory sensitivity flag", () => {
  it("flags a login / payment / admin URL", () => {
    expect(flagUrlConcern("https://bank.example.com/login").sensitive).toBe(true);
    expect(flagUrlConcern("https://shop.example.com/checkout").sensitive).toBe(true);
  });

  it("does not flag an ordinary docs URL", () => {
    expect(flagUrlConcern("https://example.com/docs/api").sensitive).toBe(false);
  });
});

describe("validateBrowserPlan — read-only, planning-only", () => {
  it("accepts a well-formed read-only plan", () => {
    expect(validateBrowserPlan(VALID).valid).toBe(true);
  });

  it("rejects a mutating proposedAction — login / submit / purchase", () => {
    for (const action of ["login", "submit", "purchase", "fill-form", "click"]) {
      const r = validateBrowserPlan({ ...VALID, proposedAction: action });
      expect(r.valid).toBe(false);
    }
    expect(FORBIDDEN_BROWSER_ACTIONS).toContain("login");
    expect(FORBIDDEN_BROWSER_ACTIONS).toContain("purchase");
  });

  it("rejects a proposedAction outside the 4 read-only kinds", () => {
    expect(validateBrowserPlan({ ...VALID, proposedAction: "scroll" }).valid).toBe(false);
  });

  it("rejects a non-http(s) targetUrl", () => {
    expect(validateBrowserPlan({ ...VALID, targetUrl: "javascript:alert(1)" }).valid).toBe(false);
    expect(validateBrowserPlan({ ...VALID, targetUrl: "file:///x" }).valid).toBe(false);
  });

  it("rejects a forbidden imperative/action/secret key", () => {
    for (const key of ["command", "exec", "login", "submit", "token"]) {
      expect(validateBrowserPlan({ ...VALID, [key]: "x" }).valid).toBe(false);
    }
  });

  it("rejects an unknown key and a bad approvalStatus", () => {
    expect(validateBrowserPlan({ ...VALID, surprise: 1 }).valid).toBe(false);
    expect(validateBrowserPlan({ ...VALID, approvalStatus: "executed" }).valid).toBe(false);
  });
});

describe("parseBrowserPlanLog — lenient JSONL parsing", () => {
  it("keeps valid plans and skips junk + forbidden-action lines", () => {
    const log = [
      JSON.stringify(VALID),
      "not json",
      JSON.stringify({ ...VALID, id: "plan:2", proposedAction: "purchase" }),
      JSON.stringify({ ...VALID, id: "plan:3" }),
    ].join("\n");
    expect(parseBrowserPlanLog(log).map((p) => p.id)).toEqual(["plan:1", "plan:3"]);
  });
});
