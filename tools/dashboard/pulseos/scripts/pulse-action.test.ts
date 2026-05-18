import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { runAction as tsRunAction } from "../lib/pulse/action-gateway";
import {
  ACTION_TYPES as TS_ACTION_TYPES,
  isAllowedAction as tsIsAllowed,
  validateActionRequest as tsValidate,
} from "../lib/pulse/actions";
import type { ActionRequest } from "../lib/pulse/actions";
import type { ApprovalIntent } from "../lib/pulse/approvals";
import {
  ACTION_TYPES,
  RESULTS_DIR,
  appendActionResult,
  isAllowedAction,
  runAction,
  validateActionRequest,
} from "./pulse-action.mjs";

const RAN_AT = "2026-05-18T12:00:00Z";

function request(overrides: Partial<ActionRequest> = {}): ActionRequest {
  return {
    id: "act-1",
    task_id: "task-x",
    approval_id: "appr-1",
    action: "emit_event",
    params: { note: "demo" },
    requested_at: "2026-05-18T11:00:00Z",
    ...overrides,
  };
}

function approval(overrides: Partial<ApprovalIntent> = {}): ApprovalIntent {
  return {
    id: "appr-1",
    task_id: "task-x",
    requested_action: "emit_event",
    summary: "approve a demo emit_event",
    risk: "low",
    status: "approved",
    created_at: "2026-05-18T10:00:00Z",
    decided_at: "2026-05-18T10:30:00Z",
    decided_by: "parth",
    ...overrides,
  };
}

describe("pulse-action ↔ action-gateway.ts / actions.ts parity (drift fails here)", () => {
  it("action types match the canonical module", () => {
    expect([...ACTION_TYPES].sort()).toEqual([...TS_ACTION_TYPES].sort());
  });

  it("isAllowedAction agrees", () => {
    for (const name of [...ACTION_TYPES, "rm_rf", "git_push", ""]) {
      expect(isAllowedAction(name)).toBe(tsIsAllowed(name));
    }
  });

  it("validateActionRequest agrees across a battery of cases", () => {
    const cases: Record<string, unknown>[] = [
      request(),
      request({ params: { command: "x" } as Record<string, string> }),
      request({ params: { nested: { a: 1 } } as unknown as Record<string, string> }),
      { not: "a request" },
    ];
    for (const c of cases) {
      expect(validateActionRequest(c).valid).toBe(tsValidate(c).valid);
    }
  });

  it("runAction produces an identical ActionResult across the decision matrix", () => {
    const cases: { req: ActionRequest; approvals: ApprovalIntent[] }[] = [
      { req: request(), approvals: [approval()] }, // completed
      { req: request(), approvals: [] }, // no approval
      { req: request(), approvals: [approval({ status: "pending", decided_at: undefined, decided_by: undefined })] },
      { req: request(), approvals: [approval({ status: "rejected" })] },
      { req: request({ action: "rm_rf" }), approvals: [approval({ requested_action: "rm_rf" })] },
      { req: request({ action: "emit_event" }), approvals: [approval({ requested_action: "record_mock_decision" })] },
      {
        req: request({ params: { command: "rm -rf /" } as Record<string, string> }),
        approvals: [approval()],
      },
      {
        req: request({ action: "record_mock_decision", params: { target_approval: "appr-1" } }),
        approvals: [approval({ requested_action: "record_mock_decision" })],
      },
    ];
    for (const { req, approvals } of cases) {
      expect(runAction(req, approvals, RAN_AT)).toEqual(tsRunAction(req, approvals, RAN_AT));
    }
  });
});

const tempResults: string[] = [];
function tempResultsLog(name: string): string {
  const p = join(RESULTS_DIR, `test-action-results-${name}.jsonl`);
  tempResults.push(p);
  return p;
}
afterEach(() => {
  for (const p of tempResults.splice(0)) rmSync(p, { force: true });
});

describe("appendActionResult — path-bounded", () => {
  it("appends a result and refuses a path outside .pulseos/", () => {
    const log = tempResultsLog("ok");
    const result = runAction(request(), [approval()], RAN_AT);
    appendActionResult(result, log);
    expect(existsSync(log)).toBe(true);
    expect(() => appendActionResult(result, "/tmp/evil-results.jsonl")).toThrow(
      /outside the allowed/,
    );
  });
});
