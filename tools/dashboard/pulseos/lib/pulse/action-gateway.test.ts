import { describe, expect, it } from "vitest";

import { runAction } from "./action-gateway";
import type { ActionRequest } from "./actions";
import type { ApprovalIntent } from "./approvals";

const RAN_AT = "2026-05-18T12:00:00Z";

/** A well-formed ActionRequest with overridable fields. */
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

/** An approved ApprovalIntent for `emit_event`. */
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

describe("runAction — the approval gate", () => {
  it("cannot execute without any approval in the ledger", () => {
    const r = runAction(request(), [], RAN_AT);
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/no approval/);
  });

  it("cannot execute against a pending approval", () => {
    const r = runAction(request(), [approval({ status: "pending", decided_at: undefined, decided_by: undefined })], RAN_AT);
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/pending, not approved/);
  });

  it("cannot execute against a rejected approval", () => {
    const r = runAction(request(), [approval({ status: "rejected" })], RAN_AT);
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/rejected, not approved/);
  });

  it("cannot execute against an expired approval", () => {
    const r = runAction(request(), [approval({ status: "expired", decided_by: undefined })], RAN_AT);
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/expired, not approved/);
  });

  it("cannot execute when the approval authorises a different action", () => {
    const r = runAction(
      request({ action: "emit_event" }),
      [approval({ requested_action: "record_mock_decision" })],
      RAN_AT,
    );
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/mismatch/);
  });
});

describe("runAction — the allowlist + param gates", () => {
  it("cannot execute an unknown action", () => {
    const r = runAction(request({ action: "rm_rf" }), [approval({ requested_action: "rm_rf" })], RAN_AT);
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/unknown action/);
  });

  it("cannot execute with a forbidden imperative param key", () => {
    const r = runAction(
      request({ params: { command: "rm -rf /" } as Record<string, string> }),
      [approval()],
      RAN_AT,
    );
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/invalid action request/);
  });

  it("cannot execute with a non-scalar param", () => {
    const r = runAction(
      request({ params: { nested: { a: 1 } } as unknown as Record<string, string> }),
      [approval()],
      RAN_AT,
    );
    expect(r.status).toBe("rejected");
  });
});

describe("runAction — approved demo actions succeed", () => {
  it("emit_event completes as a dry-run validate (appends nothing)", () => {
    const r = runAction(request({ action: "emit_event" }), [approval({ requested_action: "emit_event" })], RAN_AT);
    expect(r.status).toBe("completed");
    expect(r.detail).toMatch(/dry-run validate/);
    expect(r.detail).toMatch(/[Nn]othing was appended/);
    expect(r.ran_at).toBe(RAN_AT);
    expect(r.id).toBe("res:act-1");
  });

  it("dry_run_notification_preview completes and sends nothing", () => {
    const r = runAction(
      request({ action: "dry_run_notification_preview", params: { title: "Build done" } }),
      [approval({ requested_action: "dry_run_notification_preview" })],
      RAN_AT,
    );
    expect(r.status).toBe("completed");
    expect(r.detail).toMatch(/nothing was sent/);
    expect(r.detail).toMatch(/Build done/);
  });

  it("record_mock_decision completes without writing the approval ledger", () => {
    const r = runAction(
      request({ action: "record_mock_decision", params: { decision: "approve", target_approval: "appr-other" } }),
      [approval({ requested_action: "record_mock_decision" })],
      RAN_AT,
    );
    expect(r.status).toBe("completed");
    expect(r.detail).toMatch(/ledger was not written/);
  });

  it("record_mock_decision cannot decide its own authorising approval", () => {
    const r = runAction(
      request({
        action: "record_mock_decision",
        approval_id: "appr-1",
        params: { decision: "approve", target_approval: "appr-1" },
      }),
      [approval({ id: "appr-1", requested_action: "record_mock_decision" })],
      RAN_AT,
    );
    expect(r.status).toBe("rejected");
    expect(r.detail).toMatch(/self-authorisation is forbidden/);
  });
});
