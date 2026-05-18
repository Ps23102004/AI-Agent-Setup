import { describe, expect, it } from "vitest";

import type { OpenClawProbe } from "./transport";
import {
  FORBIDDEN_PHONE_KEYS,
  OUTBOUND_EVENTS,
  decideSend,
  dispatchSend,
  isOutboundEvent,
  parsePhoneSendLog,
  validatePhoneSendRecord,
  type PhoneSendRecord,
} from "./phone-dispatch";

/** A probe with every gate green — used to prove dispatch is STILL dry-run. */
const ALL_GREEN: OpenClawProbe = {
  cliPresent: true,
  configPresent: true,
  version: "2026.9.0",
  canonicalBuild: true,
  fullDiskAccess: true,
  gatewayReachable: true,
  imessageHealthy: true,
};

const NO_OPENCLAW: OpenClawProbe = {
  cliPresent: false,
  configPresent: false,
  canonicalBuild: false,
  fullDiskAccess: false,
  gatewayReachable: false,
  imessageHealthy: false,
};

const VALID: PhoneSendRecord = {
  id: "snd:1",
  taskId: "task-17",
  event: "tests-passed",
  title: "+ Tests passed",
  body: "215 tests passed",
  priority: "normal",
  mode: "dry-run",
  delivered: false,
  approvalId: null,
  status: "previewed",
  note: "dry-run preview",
  ranAt: "2026-05-18T19:00:00.000Z",
};

describe("outbound events — the 5-event allowlist", () => {
  it("allows exactly the 5 workflow events", () => {
    expect(OUTBOUND_EVENTS).toHaveLength(5);
    expect(isOutboundEvent("tests-passed")).toBe(true);
    expect(isOutboundEvent("approval-needed")).toBe(true);
  });

  it("rejects an event outside the allowlist", () => {
    expect(isOutboundEvent("codex-planning")).toBe(false);
    expect(isOutboundEvent("anything")).toBe(false);
  });
});

describe("decideSend — always dry-run, by construction", () => {
  it("is dry-run even when every probe gate is green", () => {
    const d = decideSend(ALL_GREEN);
    expect(d.mode).toBe("dry-run");
    expect(d.realSendAvailable).toBe(false);
    expect(d.reason).toContain("Codex review");
  });

  it("is dry-run when OpenClaw is absent", () => {
    const d = decideSend(NO_OPENCLAW);
    expect(d.mode).toBe("dry-run");
    expect(d.reason).toContain("unmet");
  });
});

describe("dispatchSend — the dry-run preview", () => {
  it("renders an allowed event into a previewed, undelivered record", () => {
    const rec = dispatchSend(
      "snd:9",
      "tests-failed",
      { taskId: "task-17", detail: "3 tests failed" },
      null,
      "2026-05-18T19:05:00.000Z",
    );
    expect(rec.status).toBe("previewed");
    expect(rec.mode).toBe("dry-run");
    expect(rec.delivered).toBe(false);
    expect(rec.priority).toBe("attention");
    expect(rec.title.length).toBeGreaterThan(0);
  });

  it("blocks an event outside the allowlist — still auditable", () => {
    const rec = dispatchSend(
      "snd:10",
      "claude-executing",
      { taskId: "task-17", detail: "x" },
      null,
      "2026-05-18T19:06:00.000Z",
    );
    expect(rec.status).toBe("blocked");
    expect(rec.delivered).toBe(false);
  });

  it("carries an approval id when one is supplied", () => {
    const rec = dispatchSend(
      "snd:11",
      "approval-needed",
      { taskId: "task-17", detail: "approve the action" },
      "appr:1",
      "2026-05-18T19:07:00.000Z",
    );
    expect(rec.approvalId).toBe("appr:1");
  });
});

describe("validatePhoneSendRecord — shape + inbound guard", () => {
  it("accepts a well-formed record", () => {
    expect(validatePhoneSendRecord(VALID).valid).toBe(true);
  });

  it("rejects delivered !== false and mode !== dry-run", () => {
    expect(validatePhoneSendRecord({ ...VALID, delivered: true }).valid).toBe(false);
    expect(validatePhoneSendRecord({ ...VALID, mode: "live" }).valid).toBe(false);
  });

  it("rejects every inbound key — outbound-only is structural", () => {
    for (const key of ["reply", "inbound", "incoming", "command", "webhook", "listener"]) {
      expect(validatePhoneSendRecord({ ...VALID, [key]: "x" }).valid).toBe(false);
    }
    expect(FORBIDDEN_PHONE_KEYS).toContain("reply");
    expect(FORBIDDEN_PHONE_KEYS).toContain("inbound");
  });

  it("rejects an event outside the allowlist and an unknown key", () => {
    expect(validatePhoneSendRecord({ ...VALID, event: "codex-planning" }).valid).toBe(false);
    expect(validatePhoneSendRecord({ ...VALID, extra: 1 }).valid).toBe(false);
  });
});

describe("parsePhoneSendLog — lenient JSONL parsing", () => {
  it("keeps valid records and skips junk and inbound-tainted lines", () => {
    const log = [
      JSON.stringify(VALID),
      "not json",
      JSON.stringify({ ...VALID, id: "snd:2", reply: "hi" }),
      JSON.stringify({ ...VALID, id: "snd:3" }),
    ].join("\n");
    expect(parsePhoneSendLog(log).map((r) => r.id)).toEqual(["snd:1", "snd:3"]);
  });
});
