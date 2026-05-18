import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_GRANT_KEYS as TS_FORBIDDEN,
  GENESIS_HASH as TS_GENESIS,
  GRANT_KEYS as TS_KEYS,
  GRANT_SCOPES as TS_SCOPES,
  buildGrant as tsBuild,
  hashGrant as tsHash,
  validateApprovalGrant as tsValidate,
  verifyGrantChain as tsVerify,
  type GrantInput,
} from "../lib/pulse/approval-bridge";
import {
  FORBIDDEN_GRANT_KEYS,
  GENESIS_HASH,
  GRANT_KEYS,
  GRANT_LOG_PATH,
  GRANT_SCOPES,
  appendGrant,
  buildGrant,
  hashGrant,
  parseGrantLedger,
  validateApprovalGrant,
  verifyGrantChain,
} from "./pulse-approval-grant.mjs";

const INPUT: GrantInput = {
  id: "grant:1",
  approvalId: "appr:1",
  taskId: "task-18",
  requestedAction: "emit_event",
  target: "the local event log (dry-run)",
  scope: "single-action",
  risk: "low",
  operator: "parth",
  grantedAt: "2026-05-18T19:00:00.000Z",
  expiresAt: "2026-05-18T20:00:00.000Z",
};

describe("pulse-approval-grant ↔ approval-bridge.ts parity (drift fails here)", () => {
  it("scopes, keys, genesis, and the forbidden-key list match", () => {
    expect([...GRANT_SCOPES].sort()).toEqual([...TS_SCOPES].sort());
    expect([...GRANT_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect(GENESIS_HASH).toBe(TS_GENESIS);
    expect([...FORBIDDEN_GRANT_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
  });

  it("hashGrant + buildGrant agree with the canonical module", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(g).toEqual(tsBuild(INPUT, GENESIS_HASH));
    expect(hashGrant(g)).toBe(tsHash(g));
  });

  it("validateApprovalGrant agrees on valid and tampered grants", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    const cases: unknown[] = [g, { ...g, target: "tampered" }, { ...g, execute: 1 }, null];
    for (const c of cases) {
      expect(validateApprovalGrant(c).valid).toBe(tsValidate(c).valid);
    }
  });

  it("verifyGrantChain agrees on an intact and a broken chain", () => {
    let prev = GENESIS_HASH;
    const chain = [];
    for (let i = 0; i < 3; i++) {
      const g = buildGrant({ ...INPUT, id: `grant:${i}` }, prev);
      chain.push(g);
      prev = g.contentHash;
    }
    expect(verifyGrantChain(chain)).toEqual(tsVerify(chain));
    const broken = [...chain];
    broken[1] = { ...broken[1], target: "edited" };
    expect(verifyGrantChain(broken).intact).toBe(tsVerify(broken).intact);
  });
});

describe("pulse-approval-grant — chain + log helpers", () => {
  it("a freshly built grant validates and a tampered one does not", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(validateApprovalGrant(g).valid).toBe(true);
    expect(validateApprovalGrant({ ...g, risk: "critical" }).valid).toBe(false);
  });

  it("parseGrantLedger keeps valid grants and skips tampered lines", () => {
    const a = buildGrant({ ...INPUT, id: "grant:a" }, GENESIS_HASH);
    const b = buildGrant({ ...INPUT, id: "grant:b" }, a.contentHash);
    const tampered = JSON.stringify({ ...a, target: "tampered" });
    const log = [JSON.stringify(a), "junk", tampered, JSON.stringify(b)].join("\n");
    expect(parseGrantLedger(log).map((g) => g.id)).toEqual(["grant:a", "grant:b"]);
  });

  it("points the grant ledger at the git-ignored .pulseos dir", () => {
    expect(GRANT_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]approval-grants\.jsonl$/);
  });

  it("appendGrant refuses a path outside .pulseos/", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(() => appendGrant(g, "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
