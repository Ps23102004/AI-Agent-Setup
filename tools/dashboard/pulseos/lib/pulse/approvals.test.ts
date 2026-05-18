import { describe, expect, it } from "vitest";

import {
  APPROVAL_SUMMARY_MAX,
  FORBIDDEN_APPROVAL_KEYS,
  type ApprovalIntent,
  deriveApprovalQueue,
  foldApprovalLedger,
  parseApprovalLedger,
  validateApprovalIntent,
} from "./approvals";

/** A well-formed pending ApprovalIntent with overridable fields. */
function pending(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "appr-1",
    task_id: "task-x",
    requested_action: "emit_event",
    summary: "approve a demo emit_event action",
    risk: "low",
    status: "pending",
    created_at: "2026-05-18T10:00:00Z",
    ...overrides,
  };
}

/** A well-formed decided (approved) ApprovalIntent. */
function approved(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return pending({
    status: "approved",
    decided_at: "2026-05-18T10:05:00Z",
    decided_by: "parth",
    ...overrides,
  });
}

describe("validateApprovalIntent", () => {
  it("accepts a well-formed pending intent", () => {
    expect(validateApprovalIntent(pending()).valid).toBe(true);
  });

  it("accepts a well-formed approved intent", () => {
    expect(validateApprovalIntent(approved()).valid).toBe(true);
  });

  it("rejects every forbidden imperative/authority/secret key", () => {
    for (const key of FORBIDDEN_APPROVAL_KEYS) {
      const result = validateApprovalIntent(pending({ [key]: "x" }));
      expect(result.valid).toBe(false);
    }
  });

  it("rejects an unknown extra key", () => {
    const result = validateApprovalIntent(pending({ extra: "nope" }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join()).toMatch(/unknown key/);
  });

  it("rejects a bad risk and a bad status", () => {
    expect(validateApprovalIntent(pending({ risk: "spicy" })).valid).toBe(false);
    expect(validateApprovalIntent(pending({ status: "maybe" })).valid).toBe(false);
  });

  it("a pending intent must not carry decided_at or decided_by", () => {
    expect(validateApprovalIntent(pending({ decided_at: "2026-05-18T10:05:00Z" })).valid).toBe(
      false,
    );
    expect(validateApprovalIntent(pending({ decided_by: "parth" })).valid).toBe(false);
  });

  it("approved and rejected require both decided_at and decided_by", () => {
    expect(validateApprovalIntent(approved({ decided_at: undefined })).valid).toBe(false);
    expect(validateApprovalIntent(approved({ decided_by: undefined })).valid).toBe(false);
    expect(validateApprovalIntent(approved({ status: "rejected", decided_by: undefined })).valid).toBe(
      false,
    );
  });

  it("expired requires decided_at", () => {
    expect(
      validateApprovalIntent(pending({ status: "expired" })).valid,
    ).toBe(false);
    expect(
      validateApprovalIntent(pending({ status: "expired", decided_at: "2026-05-18T11:00:00Z" }))
        .valid,
    ).toBe(true);
  });

  it("rejects an over-long summary and a bad timestamp", () => {
    expect(validateApprovalIntent(pending({ summary: "x".repeat(APPROVAL_SUMMARY_MAX + 1) })).valid).toBe(
      false,
    );
    expect(validateApprovalIntent(pending({ created_at: "not-a-date" })).valid).toBe(false);
  });
});

describe("parseApprovalLedger", () => {
  it("parses valid lines and surfaces invalid ones", () => {
    const text = [
      JSON.stringify(pending({ id: "appr-1" })),
      "{not json}",
      JSON.stringify(pending({ id: "appr-2", command: "rm -rf /" })),
      JSON.stringify(approved({ id: "appr-3" })),
    ].join("\n");
    const parsed = parseApprovalLedger(text);
    expect(parsed.records).toHaveLength(2); // appr-1, appr-3
    expect(parsed.invalid).toHaveLength(2); // bad json, forbidden key
  });
});

describe("foldApprovalLedger — append-only, latest-per-id wins", () => {
  it("reduces same-id records to the latest snapshot", () => {
    const records = [
      validIntent(pending({ id: "appr-1" })),
      validIntent(pending({ id: "appr-2" })),
      validIntent(approved({ id: "appr-1" })), // a later decision on appr-1
    ];
    const folded = foldApprovalLedger(records);
    expect(folded).toHaveLength(2);
    expect(folded.find((r) => r.id === "appr-1")?.status).toBe("approved");
    expect(folded.find((r) => r.id === "appr-2")?.status).toBe("pending");
  });
});

describe("deriveApprovalQueue", () => {
  it("orders pending first, then decided", () => {
    const records = [
      validIntent(approved({ id: "appr-1" })),
      validIntent(pending({ id: "appr-2" })),
    ];
    const queue = deriveApprovalQueue(records);
    expect(queue[0].status).toBe("pending");
    expect(queue[1].status).toBe("approved");
  });
});

/** Helper: validate-and-unwrap, used to build folded-ledger inputs in tests. */
function validIntent(raw: Record<string, unknown>): ApprovalIntent {
  const result = validateApprovalIntent(raw);
  if (!result.valid) throw new Error(`test fixture invalid: ${result.errors.join("; ")}`);
  return result.intent;
}
