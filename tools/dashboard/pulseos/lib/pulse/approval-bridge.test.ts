import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_GRANT_KEYS,
  GENESIS_HASH,
  GRANT_KEYS,
  buildGrant,
  grantStatus,
  hashGrant,
  isGrantActive,
  parseGrantLedger,
  validateApprovalGrant,
  verifyGrantChain,
  type ApprovalGrant,
  type GrantInput,
} from "./approval-bridge";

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

/** Build a small intact chain of `n` grants. */
function chainOf(n: number): ApprovalGrant[] {
  const grants: ApprovalGrant[] = [];
  let prev = GENESIS_HASH;
  for (let i = 0; i < n; i++) {
    const g = buildGrant({ ...INPUT, id: `grant:${i}` }, prev);
    grants.push(g);
    prev = g.contentHash;
  }
  return grants;
}

describe("buildGrant + hashGrant — deterministic fingerprint", () => {
  it("builds a grant with a content hash", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(g.contentHash.length).toBeGreaterThan(0);
    expect(g.prevHash).toBe(GENESIS_HASH);
  });

  it("hashGrant is deterministic and the keys are the 12 fields", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(hashGrant(g)).toBe(g.contentHash);
    expect(GRANT_KEYS).toHaveLength(12);
  });

  it("any field change changes the hash", () => {
    const a = buildGrant(INPUT, GENESIS_HASH);
    const b = buildGrant({ ...INPUT, target: "a different target" }, GENESIS_HASH);
    expect(a.contentHash).not.toBe(b.contentHash);
  });
});

describe("validateApprovalGrant — shape, guards, integrity", () => {
  it("accepts a well-formed, untampered grant", () => {
    expect(validateApprovalGrant(buildGrant(INPUT, GENESIS_HASH)).valid).toBe(true);
  });

  it("rejects a tampered grant — the contentHash no longer matches", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    const tampered = { ...g, target: "a sneakily edited target" };
    const r = validateApprovalGrant(tampered);
    expect(r.valid).toBe(false);
    if (!r.valid) expect(r.errors.join(" ")).toContain("tampered");
  });

  it("rejects a forbidden execute/release key", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    for (const key of ["execute", "release", "command", "dispatch"]) {
      expect(validateApprovalGrant({ ...g, [key]: "x" }).valid).toBe(false);
    }
    expect(FORBIDDEN_GRANT_KEYS).toContain("execute");
    expect(FORBIDDEN_GRANT_KEYS).toContain("release");
  });

  it("rejects expiresAt that is not after grantedAt", () => {
    const bad = buildGrant(
      { ...INPUT, expiresAt: "2026-05-18T18:00:00.000Z" },
      GENESIS_HASH,
    );
    expect(validateApprovalGrant(bad).valid).toBe(false);
  });

  it("rejects a missing operator identity", () => {
    const r = validateApprovalGrant(buildGrant({ ...INPUT, operator: "" }, GENESIS_HASH));
    expect(r.valid).toBe(false);
  });

  it("rejects an unknown scope", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(validateApprovalGrant({ ...g, scope: "global" }).valid).toBe(false);
  });
});

describe("verifyGrantChain — tamper-evident audit linkage", () => {
  it("an intact chain verifies", () => {
    const v = verifyGrantChain(chainOf(4));
    expect(v.intact).toBe(true);
    expect(v.brokenAt).toBeNull();
  });

  it("an empty ledger is intact", () => {
    expect(verifyGrantChain([]).intact).toBe(true);
  });

  it("detects a broken link when a grant is edited in place", () => {
    const chain = chainOf(4);
    // Tamper with grant 2 without recomputing its hash.
    chain[2] = { ...chain[2], target: "edited after the fact" };
    const v = verifyGrantChain(chain);
    expect(v.intact).toBe(false);
    expect(v.brokenAt).toBe(2);
  });

  it("detects a re-hashed grant whose prevHash no longer links", () => {
    const chain = chainOf(4);
    // Re-hash grant 2 honestly — but now its prevHash chain to grant 3 breaks.
    chain[2] = buildGrant({ ...INPUT, id: "grant:2" }, chain[1].contentHash);
    chain[2] = { ...chain[2], target: "edited", contentHash: hashGrant({ ...chain[2], target: "edited" }) };
    const v = verifyGrantChain(chain);
    expect(v.intact).toBe(false);
  });
});

describe("parseGrantLedger — lenient JSONL parsing", () => {
  it("keeps valid grants and skips junk and tampered lines", () => {
    const chain = chainOf(2);
    const tampered = JSON.stringify({ ...chain[0], target: "tampered" });
    const log = [JSON.stringify(chain[0]), "junk", tampered, JSON.stringify(chain[1])].join("\n");
    expect(parseGrantLedger(log).map((g) => g.id)).toEqual(["grant:0", "grant:1"]);
  });
});

describe("expiry — a grant does not live forever", () => {
  it("isGrantActive is true before expiry and false after", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(isGrantActive(g, "2026-05-18T19:30:00.000Z")).toBe(true);
    expect(isGrantActive(g, "2026-05-18T21:00:00.000Z")).toBe(false);
  });

  it("grantStatus reports active then expired", () => {
    const g = buildGrant(INPUT, GENESIS_HASH);
    expect(grantStatus(g, "2026-05-18T19:30:00.000Z")).toBe("active");
    expect(grantStatus(g, "2026-05-18T21:00:00.000Z")).toBe("expired");
  });
});
