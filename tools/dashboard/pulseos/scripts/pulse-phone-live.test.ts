import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_PHONE_LIVE_KEYS as TS_FORBIDDEN,
  LIVE_OUTBOUND_EVENTS as TS_EVENTS,
  PHONE_LIVE_KEYS as TS_KEYS,
  dispatchLiveSend as tsDispatch,
  evaluatePhoneLiveReadiness as tsEvaluate,
  parsePhoneLiveSendLog as tsParse,
  summarizePhoneLiveSends as tsSummarize,
  validatePhoneLiveSendRecord as tsValidate,
  type PhoneLiveProbe,
} from "../lib/pulse/phone-live";
import {
  FORBIDDEN_PHONE_LIVE_KEYS,
  LIVE_OUTBOUND_EVENTS,
  PHONE_LIVE_KEYS,
  PHONE_LIVE_LOG_PATH,
  dispatchLiveSend,
  evaluatePhoneLiveReadiness,
  isLiveOutboundEvent,
  parsePhoneLiveSendLog,
  summarizePhoneLiveSends,
  validatePhoneLiveSendRecord,
} from "./pulse-phone-live.mjs";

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
const AUDITED: PhoneLiveProbe = { ...ALL_MET, canonicalBuild: false, fullDiskAccess: false, operatorLiveFlag: false };
const CTX = { taskId: "task-26", detail: "done" };

describe("pulse-phone-live ↔ phone-live.ts parity (drift fails here)", () => {
  it("event + key sets match the canonical module", () => {
    expect([...LIVE_OUTBOUND_EVENTS]).toEqual([...TS_EVENTS]);
    expect([...PHONE_LIVE_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect([...FORBIDDEN_PHONE_LIVE_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
  });

  it("evaluatePhoneLiveReadiness agrees on the all-met and audited probes", () => {
    expect(evaluatePhoneLiveReadiness(ALL_MET)).toEqual(tsEvaluate(ALL_MET));
    expect(evaluatePhoneLiveReadiness(AUDITED)).toEqual(tsEvaluate(AUDITED));
  });

  it("dispatchLiveSend agrees — dry-run, blocked, and live records", () => {
    const dryR = evaluatePhoneLiveReadiness(AUDITED);
    const liveR = evaluatePhoneLiveReadiness(ALL_MET);
    expect(dispatchLiveSend("phl:1", "task-completed", CTX, "op", dryR, "2026-05-18T21:00:00.000Z", null)).toEqual(
      tsDispatch("phl:1", "task-completed", CTX, "op", dryR, "2026-05-18T21:00:00.000Z", null),
    );
    expect(dispatchLiveSend("phl:2", "tests-failed", CTX, "op", liveR, "2026-05-18T21:00:00.000Z", null)).toEqual(
      tsDispatch("phl:2", "tests-failed", CTX, "op", liveR, "2026-05-18T21:00:00.000Z", null),
    );
    const outcome = { delivered: true, status: "delivered" as const, note: "sent" };
    expect(
      dispatchLiveSend("phl:3", "task-completed", CTX, "op", liveR, "2026-05-18T21:00:00.000Z", outcome),
    ).toEqual(tsDispatch("phl:3", "task-completed", CTX, "op", liveR, "2026-05-18T21:00:00.000Z", outcome));
  });

  it("validate + parse + summarize agree", () => {
    const dryR = evaluatePhoneLiveReadiness(AUDITED);
    const rec = dispatchLiveSend("phl:1", "task-completed", CTX, "op", dryR, "2026-05-18T21:00:00.000Z", null);
    for (const candidate of [rec, { ...rec, reply: "x" }, { ...rec, target: "+1" }, { ...rec, delivered: true }]) {
      expect(validatePhoneLiveSendRecord(candidate).valid).toBe(tsValidate(candidate).valid);
    }
    const log = [JSON.stringify(rec), "junk"].join("\n");
    expect(parsePhoneLiveSendLog(log)).toEqual(tsParse(log));
    expect(summarizePhoneLiveSends([rec])).toEqual(tsSummarize([rec]));
  });
});

describe("pulse-phone-live — Phase 26 CLI helpers", () => {
  it("points the live-send log at the git-ignored .pulseos dir", () => {
    expect(PHONE_LIVE_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]phone-live-sends\.jsonl$/);
  });

  it("the audited environment evaluates to dry-run", () => {
    expect(evaluatePhoneLiveReadiness(AUDITED).mode).toBe("dry-run");
  });

  it("isLiveOutboundEvent gates the live-eligible classes", () => {
    expect(isLiveOutboundEvent("task-completed")).toBe(true);
    expect(isLiveOutboundEvent("tests-passed")).toBe(false);
  });
});
