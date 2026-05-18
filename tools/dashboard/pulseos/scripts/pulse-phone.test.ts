import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_PHONE_KEYS as TS_FORBIDDEN,
  OUTBOUND_EVENTS as TS_EVENTS,
  PHONE_SEND_KEYS as TS_KEYS,
  SEND_STATUSES as TS_STATUSES,
  dispatchSend as tsDispatch,
  validatePhoneSendRecord as tsValidate,
} from "../lib/pulse/phone-dispatch";
import {
  FORBIDDEN_PHONE_KEYS,
  OUTBOUND_EVENTS,
  PHONE_LOG_PATH,
  PHONE_SEND_KEYS,
  SEND_STATUSES,
  appendPhoneSend,
  dispatchSend,
  parsePhoneSendLog,
  probeOpenClaw,
  validatePhoneSendRecord,
} from "./pulse-phone.mjs";

describe("pulse-phone ↔ phone-dispatch.ts parity (drift fails here)", () => {
  it("events, statuses, keys, and the forbidden-key list match", () => {
    expect([...OUTBOUND_EVENTS].sort()).toEqual([...TS_EVENTS].sort());
    expect([...SEND_STATUSES].sort()).toEqual([...TS_STATUSES].sort());
    expect([...PHONE_SEND_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect([...FORBIDDEN_PHONE_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
  });

  it("dispatchSend agrees with the canonical module on every outbound event", () => {
    for (const event of TS_EVENTS) {
      const ctx = { taskId: "task-17", detail: `detail for ${event}` };
      expect(dispatchSend("snd:x", event, ctx, null, "2026-05-18T19:00:00.000Z")).toEqual(
        tsDispatch("snd:x", event, ctx, null, "2026-05-18T19:00:00.000Z"),
      );
    }
  });

  it("dispatchSend agrees when an event is blocked", () => {
    const ctx = { taskId: "task-17", detail: "x" };
    expect(dispatchSend("snd:b", "codex-planning", ctx, null, "2026-05-18T19:00:00.000Z")).toEqual(
      tsDispatch("snd:b", "codex-planning", ctx, null, "2026-05-18T19:00:00.000Z"),
    );
  });

  it("validatePhoneSendRecord agrees on valid and inbound-tainted records", () => {
    const base = dispatchSend("snd:1", "tests-passed", { taskId: "t", detail: "d" }, null, "2026-05-18T19:00:00.000Z");
    const cases: unknown[] = [base, { ...base, delivered: true }, { ...base, reply: "hi" }, null];
    for (const c of cases) {
      expect(validatePhoneSendRecord(c).valid).toBe(tsValidate(c).valid);
    }
  });
});

describe("pulse-phone — probe + log helpers", () => {
  it("probeOpenClaw returns a read-only fact object, never assuming readiness", () => {
    const p = probeOpenClaw();
    expect(typeof p.cliPresent).toBe("boolean");
    expect(typeof p.configPresent).toBe("boolean");
    // The deeper gates are unverified — kept honestly false.
    expect(p.canonicalBuild).toBe(false);
    expect(p.fullDiskAccess).toBe(false);
    expect(p.gatewayReachable).toBe(false);
    expect(p.imessageHealthy).toBe(false);
  });

  it("a dispatched send is always dry-run and undelivered", () => {
    const rec = dispatchSend("snd:9", "task-completed", { taskId: "t", detail: "done" }, null, "2026-05-18T19:00:00.000Z");
    expect(rec.mode).toBe("dry-run");
    expect(rec.delivered).toBe(false);
  });

  it("parsePhoneSendLog keeps valid records and skips junk", () => {
    const a = dispatchSend("snd:1", "tests-passed", { taskId: "t", detail: "d" }, null, "2026-05-18T19:00:00.000Z");
    const b = dispatchSend("snd:2", "tests-failed", { taskId: "t", detail: "d" }, null, "2026-05-18T19:01:00.000Z");
    const log = [JSON.stringify(a), "junk", "", JSON.stringify(b)].join("\n");
    expect(parsePhoneSendLog(log).map((r) => r.id)).toEqual(["snd:1", "snd:2"]);
  });

  it("points the phone-sends log at the git-ignored .pulseos dir", () => {
    expect(PHONE_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]phone-sends\.jsonl$/);
  });

  it("appendPhoneSend refuses a path outside .pulseos/", () => {
    const rec = dispatchSend("snd:1", "tests-passed", { taskId: "t", detail: "d" }, null, "2026-05-18T19:00:00.000Z");
    expect(() => appendPhoneSend(rec, "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
