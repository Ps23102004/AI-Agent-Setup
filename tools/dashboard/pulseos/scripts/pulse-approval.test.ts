import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  APPROVAL_RISKS as TS_RISKS,
  APPROVAL_STATUSES as TS_STATUSES,
  APPROVAL_SUMMARY_MAX as TS_SUMMARY_MAX,
  FORBIDDEN_APPROVAL_KEYS as TS_FORBIDDEN,
  foldApprovalLedger as tsFold,
  validateApprovalIntent as tsValidate,
} from "../lib/pulse/approvals";
import {
  APPROVAL_RISKS,
  APPROVAL_STATUSES,
  APPROVAL_SUMMARY_MAX,
  FORBIDDEN_APPROVAL_KEYS,
  LEDGER_DIR,
  appendApproval,
  foldApprovalLedger,
  parseApprovalLedger,
  validateApprovalIntent,
} from "./pulse-approval.mjs";

function pending(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "appr-1",
    task_id: "task-x",
    requested_action: "emit_event",
    summary: "approve a demo action",
    risk: "low",
    status: "pending",
    created_at: "2026-05-18T10:00:00Z",
    ...overrides,
  };
}

const tempLedgers: string[] = [];
function tempLedger(name: string): string {
  const p = join(LEDGER_DIR, `test-approval-${name}.jsonl`);
  tempLedgers.push(p);
  return p;
}
afterEach(() => {
  for (const p of tempLedgers.splice(0)) rmSync(p, { force: true });
});

describe("pulse-approval ↔ approvals.ts parity (drift fails here)", () => {
  it("vocabulary matches the canonical module", () => {
    expect([...APPROVAL_STATUSES].sort()).toEqual([...TS_STATUSES].sort());
    expect([...APPROVAL_RISKS].sort()).toEqual([...TS_RISKS].sort());
    expect([...FORBIDDEN_APPROVAL_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
    expect(APPROVAL_SUMMARY_MAX).toBe(TS_SUMMARY_MAX);
  });

  it("validateApprovalIntent agrees across a battery of cases", () => {
    const cases: Record<string, unknown>[] = [
      pending(),
      pending({ status: "approved", decided_at: "2026-05-18T11:00:00Z", decided_by: "parth" }),
      pending({ command: "rm -rf /" }),
      pending({ extra: "nope" }),
      pending({ risk: "spicy" }),
      pending({ decided_at: "2026-05-18T11:00:00Z" }),
      pending({ status: "expired" }),
      { not: "an approval" },
    ];
    for (const c of cases) {
      expect(validateApprovalIntent(c).valid).toBe(tsValidate(c).valid);
    }
  });

  it("foldApprovalLedger agrees — latest per id wins", () => {
    const text = [
      JSON.stringify(pending({ id: "a" })),
      JSON.stringify(pending({ id: "b" })),
      JSON.stringify(pending({ id: "a", status: "approved", decided_at: "2026-05-18T12:00:00Z", decided_by: "parth" })),
    ].join("\n");
    const recs = parseApprovalLedger(text).records;
    expect(foldApprovalLedger(recs)).toEqual(tsFold(recs as never));
  });
});

describe("appendApproval — append-only, path-bounded", () => {
  it("appends exactly one JSONL line per call", () => {
    const log = tempLedger("append");
    appendApproval(pending({ id: "appr-a" }), log);
    appendApproval(pending({ id: "appr-b" }), log);
    const lines = readFileSync(log, "utf8").split("\n").filter((l) => l.trim().length > 0);
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1]).id).toBe("appr-b");
  });

  it("throws on an invalid approval and writes nothing", () => {
    const log = tempLedger("invalid");
    expect(() => appendApproval(pending({ risk: "spicy" }), log)).toThrow(/invalid approval/);
    expect(existsSync(log)).toBe(false);
  });

  it("refuses a forbidden imperative key", () => {
    const log = tempLedger("forbidden");
    expect(() => appendApproval(pending({ shell: "x" }), log)).toThrow(/invalid approval/);
  });

  it("refuses any path outside the .pulseos/ dir", () => {
    expect(() => appendApproval(pending(), "/tmp/evil-ledger.jsonl")).toThrow(/outside the allowed/);
    expect(() => appendApproval(pending(), join(LEDGER_DIR, "..", "escape.jsonl"))).toThrow(
      /outside the allowed/,
    );
  });
});
