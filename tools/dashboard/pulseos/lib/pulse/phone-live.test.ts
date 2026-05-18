import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_PHONE_LIVE_KEYS,
  LIVE_OUTBOUND_EVENTS,
  PHONE_LIVE_KEYS,
  dispatchLiveSend,
  evaluatePhoneLiveReadiness,
  isLiveOutboundEvent,
  parsePhoneLiveSendLog,
  summarizePhoneLiveSends,
  validatePhoneLiveSendRecord,
  type LiveSendOutcome,
  type PhoneLiveProbe,
} from "./phone-live";

/** A probe with every gate met — the only configuration that permits a live send. */
const ALL_MET: PhoneLiveProbe = {
  cliPresent: true,
  configPresent: true,
  version: "canonical-1",
  canonicalBuild: true,
  gatewayReachable: true,
  fullDiskAccess: true,
  imessageHealthy: true,
  recipientAllowlisted: true,
  approvalGrantActive: true,
  operatorLiveFlag: true,
};

/** The honest 2026-05-18 environment — gateway up, but the stale build + no FDA. */
const AUDITED: PhoneLiveProbe = {
  cliPresent: true,
  configPresent: true,
  version: "2026.2.3-1",
  canonicalBuild: false,
  gatewayReachable: true,
  fullDiskAccess: false,
  imessageHealthy: false,
  recipientAllowlisted: false,
  approvalGrantActive: false,
  operatorLiveFlag: false,
};

const CTX = { taskId: "task-26", detail: "the phase 26 build finished" };

describe("evaluatePhoneLiveReadiness — the all-or-nothing gate matrix", () => {
  it("has 9 gates", () => {
    expect(evaluatePhoneLiveReadiness(ALL_MET).gates).toHaveLength(9);
  });

  it("permits a live send ONLY when every gate is met", () => {
    const r = evaluatePhoneLiveReadiness(ALL_MET);
    expect(r.allGatesMet).toBe(true);
    expect(r.mode).toBe("live");
    expect(r.realSendAvailable).toBe(true);
  });

  it("stays dry-run when ANY single gate is unmet", () => {
    for (const gate of [
      "canonicalBuild",
      "fullDiskAccess",
      "imessageHealthy",
      "recipientAllowlisted",
      "approvalGrantActive",
      "operatorLiveFlag",
    ] as const) {
      const r = evaluatePhoneLiveReadiness({ ...ALL_MET, [gate]: false });
      expect(r.allGatesMet).toBe(false);
      expect(r.mode).toBe("dry-run");
    }
  });

  it("the audited 2026-05-18 environment is dry-run — gateway up, gates unmet", () => {
    const r = evaluatePhoneLiveReadiness(AUDITED);
    expect(r.mode).toBe("dry-run");
    expect(r.unmetCount).toBeGreaterThan(0);
    expect(r.gates.find((g) => g.id === "gateway-reachable")?.met).toBe(true);
    expect(r.gates.find((g) => g.id === "canonical-build")?.met).toBe(false);
  });
});

describe("dispatchLiveSend — pure record construction", () => {
  it("a dry-run readiness always yields a dry-run record, delivered=false", () => {
    const r = evaluatePhoneLiveReadiness(AUDITED);
    const rec = dispatchLiveSend("phl:1", "task-completed", CTX, "operator", r, "2026-05-18T21:00:00.000Z", null);
    expect(rec.mode).toBe("dry-run");
    expect(rec.delivered).toBe(false);
    expect(rec.status).toBe("dry-run");
    expect(validatePhoneLiveSendRecord(rec).valid).toBe(true);
  });

  it("blocks an event outside the live-eligible allowlist", () => {
    const r = evaluatePhoneLiveReadiness(ALL_MET);
    const rec = dispatchLiveSend("phl:2", "tests-failed", CTX, "operator", r, "2026-05-18T21:00:00.000Z", null);
    expect(rec.status).toBe("blocked");
    expect(rec.delivered).toBe(false);
  });

  it("a live readiness + a delivered outcome yields a live, delivered record", () => {
    const r = evaluatePhoneLiveReadiness(ALL_MET);
    const outcome: LiveSendOutcome = { delivered: true, status: "delivered", note: "sent" };
    const rec = dispatchLiveSend("phl:3", "task-completed", CTX, "operator", r, "2026-05-18T21:00:00.000Z", outcome);
    expect(rec.mode).toBe("live");
    expect(rec.delivered).toBe(true);
    expect(rec.status).toBe("delivered");
    expect(validatePhoneLiveSendRecord(rec).valid).toBe(true);
  });

  it("a live readiness + a failed outcome records an honest failure", () => {
    const r = evaluatePhoneLiveReadiness(ALL_MET);
    const outcome: LiveSendOutcome = { delivered: false, status: "failed", note: "send failed" };
    const rec = dispatchLiveSend("phl:4", "task-completed", CTX, "operator", r, "2026-05-18T21:00:00.000Z", outcome);
    expect(rec.status).toBe("failed");
    expect(rec.delivered).toBe(false);
    expect(validatePhoneLiveSendRecord(rec).valid).toBe(true);
  });

  it("isLiveOutboundEvent accepts only the 2 checkpoint classes", () => {
    expect(isLiveOutboundEvent("task-completed")).toBe(true);
    expect(isLiveOutboundEvent("approval-needed")).toBe(true);
    expect(isLiveOutboundEvent("task-started")).toBe(false);
    expect([...LIVE_OUTBOUND_EVENTS]).toEqual(["task-completed", "approval-needed"]);
  });
});

describe("validatePhoneLiveSendRecord — the outbound-only guards", () => {
  const r = evaluatePhoneLiveReadiness(AUDITED);
  const REC = dispatchLiveSend("phl:1", "task-completed", CTX, "operator", r, "2026-05-18T21:00:00.000Z", null);

  it("rejects an inbound key — a live send never receives", () => {
    for (const key of ["reply", "inbound", "incoming", "message_in", "listener"]) {
      expect(validatePhoneLiveSendRecord({ ...REC, [key]: "x" }).valid).toBe(false);
    }
  });

  it("rejects a raw-phone-number key — the record stores only a label", () => {
    for (const key of ["target", "number", "phone", "msisdn"]) {
      expect(validatePhoneLiveSendRecord({ ...REC, [key]: "+15555550123" }).valid).toBe(false);
    }
  });

  it("rejects an imperative key and an unknown key", () => {
    expect(validatePhoneLiveSendRecord({ ...REC, exec: "x" }).valid).toBe(false);
    expect(validatePhoneLiveSendRecord({ ...REC, extra: 1 }).valid).toBe(false);
  });

  it("enforces the dry-run / delivered consistency invariants", () => {
    expect(validatePhoneLiveSendRecord({ ...REC, delivered: true }).valid).toBe(false);
    expect(validatePhoneLiveSendRecord({ ...REC, mode: "live", status: "delivered", delivered: false }).valid).toBe(
      false,
    );
  });

  it("FORBIDDEN_PHONE_LIVE_KEYS never collides with a real field name", () => {
    for (const key of PHONE_LIVE_KEYS) {
      expect(FORBIDDEN_PHONE_LIVE_KEYS).not.toContain(key.toLowerCase());
    }
  });
});

describe("parsePhoneLiveSendLog + summarizePhoneLiveSends", () => {
  it("keeps valid records, drops junk, and counts by status", () => {
    const dry = dispatchLiveSend(
      "phl:1",
      "task-completed",
      CTX,
      "operator",
      evaluatePhoneLiveReadiness(AUDITED),
      "2026-05-18T21:00:00.000Z",
      null,
    );
    const delivered = dispatchLiveSend(
      "phl:2",
      "approval-needed",
      CTX,
      "operator",
      evaluatePhoneLiveReadiness(ALL_MET),
      "2026-05-18T21:01:00.000Z",
      { delivered: true, status: "delivered", note: "sent" },
    );
    const log = [JSON.stringify(dry), "junk", JSON.stringify({ ...dry, reply: "x" }), JSON.stringify(delivered)].join(
      "\n",
    );
    const records = parsePhoneLiveSendLog(log);
    expect(records.map((r) => r.id)).toEqual(["phl:1", "phl:2"]);
    expect(summarizePhoneLiveSends(records)).toEqual({
      total: 2,
      delivered: 1,
      failed: 0,
      dryRun: 1,
      blocked: 0,
    });
  });
});

describe("the boundary — outbound-only, never an action", () => {
  it("phone-live.ts imports nothing from actions / approvals / action-gateway", () => {
    const src = readFileSync(join(__dirname, "phone-live.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']\.\/actions["']/);
    expect(src).not.toMatch(/from\s+["']\.\/approvals["']/);
    expect(src).not.toMatch(/from\s+["']\.\/action-gateway["']/);
  });
});
