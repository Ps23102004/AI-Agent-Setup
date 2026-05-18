/**
 * PulseOS — Phase 18: the approval bridge.
 *
 * Phase 10 (`approvals.ts`) gave PulseOS an `ApprovalIntent` — a record that a
 * human was asked to approve something. Phase 18 adds the **bridge**: an
 * `ApprovalGrant` that hardens an intent into a governance record with the
 * metadata Codex required — operator identity, scope, expiry, target, risk, the
 * requested action, and a tamper-evident audit chain.
 *
 * It is capture + governance, NOT release — by construction:
 *
 *   - An `ApprovalGrant` carries NO executable field. It imports nothing from
 *     `actions` or `action-gateway`; nothing reads a grant to trigger work. A
 *     grant *records authority*; it never *exercises* it.
 *   - The action gateway (`runAction`) is UNCHANGED. It still gates on an
 *     `approved` `ApprovalIntent`. A grant does not feed it. "Approval alone
 *     never executes anything" stays structurally true.
 *   - Each grant carries a `contentHash` (a deterministic fingerprint) and a
 *     `prevHash` (the previous grant's fingerprint). The ledger is a hash chain:
 *     editing any past grant breaks `verifyGrantChain` — the audit trail is
 *     tamper-EVIDENT.
 *   - A grant has an `expiresAt`. `grantStatus` reports `expired` past it — an
 *     approval does not live forever.
 *
 * Honest scope: the fingerprint is a deterministic content hash (cyrb53), not a
 * cryptographic signature. The chain is tamper-EVIDENT (an edit is detected),
 * not tamper-PROOF (it is not signed). Cryptographic signing is a separate,
 * deferred step.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "approval capture still does not release work; records include operator
 * identity, scope, expiry, risk, target, and tamper-evident audit linkage").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import { APPROVAL_RISKS, type ApprovalRisk } from "./approvals";

// ── Grant scope ─────────────────────────────────────────────────────────────

/**
 * How broad a grant is:
 *  - `single-action` — authorises exactly one action run.
 *  - `task`          — authorises the named action for one task.
 *  - `session`       — authorises the named action for a working session.
 * Narrower is safer; `single-action` is the default the CLI uses.
 */
export const GRANT_SCOPES = ["single-action", "task", "session"] as const;
export type GrantScope = (typeof GRANT_SCOPES)[number];

// ── The grant record ────────────────────────────────────────────────────────

/**
 * One approval grant — a hardened, append-only governance record that bridges
 * an `ApprovalIntent` to the metadata an audit needs. It is a SEPARATE local
 * shape — never a `PulseEvent`, `ApprovalIntent`, or `ActionRequest` — and it
 * carries no executable field.
 */
export interface ApprovalGrant {
  id: string;
  /** The `ApprovalIntent` this grant hardens (its id). */
  approvalId: string;
  /** The run this grant belongs to. */
  taskId: string;
  /** The action name being granted — a label a human reads, never a command. */
  requestedAction: string;
  /** What the action targets — a descriptive label, never a command or a path. */
  target: string;
  scope: GrantScope;
  risk: ApprovalRisk;
  /** The operator who recorded the grant — an identity string. */
  operator: string;
  /** ISO-8601 — when the grant was recorded. */
  grantedAt: string;
  /** ISO-8601 — when the grant expires; `grantStatus` reports `expired` past it. */
  expiresAt: string;
  /** The `contentHash` of the previous grant in the ledger — the chain link. */
  prevHash: string;
  /** A deterministic content fingerprint of this grant — recomputed to verify. */
  contentHash: string;
}

/** The genesis `prevHash` — the chain link of the first grant in a ledger. */
export const GENESIS_HASH = "genesis";

/** The exact set of allowed `ApprovalGrant` keys — anything else is rejected. */
export const GRANT_KEYS = [
  "id",
  "approvalId",
  "taskId",
  "requestedAction",
  "target",
  "scope",
  "risk",
  "operator",
  "grantedAt",
  "expiresAt",
  "prevHash",
  "contentHash",
] as const;

/**
 * Keys an `ApprovalGrant` must NEVER carry. Beyond the usual imperative/secret
 * keys, this rejects `execute` / `release` / `run` — a grant records authority;
 * it never exercises it.
 */
export const FORBIDDEN_GRANT_KEYS = [
  "command",
  "cmd",
  "exec",
  "execute",
  "run",
  "release",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "invoke",
  "trigger",
  "callback",
  "webhook",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
] as const;

const FORBIDDEN_GRANT_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_GRANT_KEYS);
const GRANT_KEY_SET: ReadonlySet<string> = new Set(GRANT_KEYS);
const GRANT_SCOPE_SET: ReadonlySet<string> = new Set(GRANT_SCOPES);
const APPROVAL_RISK_SET: ReadonlySet<string> = new Set(APPROVAL_RISKS);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── Content fingerprint (cyrb53 — deterministic, not cryptographic) ─────────

/** cyrb53 — a well-mixed deterministic string hash. Pure, dependency-free. */
function cyrb53(str: string, seed: number): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * The canonical string a grant is fingerprinted over — every field EXCEPT
 * `contentHash` itself, in a fixed order. `prevHash` IS included: that is what
 * links the chain.
 */
export function canonicalGrantString(
  g: Omit<ApprovalGrant, "contentHash">,
): string {
  return [
    g.id,
    g.approvalId,
    g.taskId,
    g.requestedAction,
    g.target,
    g.scope,
    g.risk,
    g.operator,
    g.grantedAt,
    g.expiresAt,
    g.prevHash,
  ].join(" ");
}

/**
 * The deterministic content fingerprint of a grant — two independent cyrb53
 * passes, concatenated as hex. Tamper-EVIDENT: any edit changes the hash.
 */
export function hashGrant(g: Omit<ApprovalGrant, "contentHash">): string {
  const s = canonicalGrantString(g);
  const a = cyrb53(s, 0).toString(16).padStart(14, "0");
  const b = cyrb53(s, 0x9e3779b9).toString(16).padStart(14, "0");
  return `${a}${b}`;
}

// ── Grant construction ──────────────────────────────────────────────────────

/** The fields an operator supplies to record a grant. */
export interface GrantInput {
  id: string;
  approvalId: string;
  taskId: string;
  requestedAction: string;
  target: string;
  scope: GrantScope;
  risk: ApprovalRisk;
  operator: string;
  grantedAt: string;
  expiresAt: string;
}

/**
 * Build a complete `ApprovalGrant` from the operator's input and the previous
 * grant's `contentHash` (`GENESIS_HASH` for the first). Pure — it computes the
 * `contentHash`; it writes nothing.
 */
export function buildGrant(input: GrantInput, prevHash: string): ApprovalGrant {
  const withoutHash: Omit<ApprovalGrant, "contentHash"> = { ...input, prevHash };
  return { ...withoutHash, contentHash: hashGrant(withoutHash) };
}

// ── Validation ──────────────────────────────────────────────────────────────

export type GrantValidation =
  | { valid: true; grant: ApprovalGrant }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as an `ApprovalGrant`: shape, the forbidden-key guard,
 * the expiry ordering (`expiresAt` after `grantedAt`), and — critically — the
 * **integrity check**: the recorded `contentHash` must equal the recomputed
 * fingerprint. A grant whose hash does not match has been tampered with and is
 * rejected.
 */
export function validateApprovalGrant(raw: unknown): GrantValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["approval grant is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_GRANT_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/authority/secret key forbidden — a grant records authority, never exercises it`,
      );
    } else if (!GRANT_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 12 ApprovalGrant fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.approvalId !== "string" || raw.approvalId.length === 0) {
    errors.push("approvalId: missing or empty");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or empty");
  }
  if (typeof raw.requestedAction !== "string" || raw.requestedAction.length === 0) {
    errors.push("requestedAction: missing or empty");
  }
  if (typeof raw.target !== "string" || raw.target.length === 0) {
    errors.push("target: missing or empty");
  }
  if (typeof raw.scope !== "string" || !GRANT_SCOPE_SET.has(raw.scope)) {
    errors.push("scope: not one of single-action/task/session");
  }
  if (typeof raw.risk !== "string" || !APPROVAL_RISK_SET.has(raw.risk)) {
    errors.push("risk: not one of low/medium/high/critical");
  }
  if (typeof raw.operator !== "string" || raw.operator.length === 0) {
    errors.push("operator: missing or empty — an identity is required");
  }
  const grantedOk = typeof raw.grantedAt === "string" && !Number.isNaN(Date.parse(raw.grantedAt));
  const expiresOk = typeof raw.expiresAt === "string" && !Number.isNaN(Date.parse(raw.expiresAt));
  if (!grantedOk) errors.push("grantedAt: missing or not an ISO-8601 timestamp");
  if (!expiresOk) errors.push("expiresAt: missing or not an ISO-8601 timestamp");
  if (grantedOk && expiresOk && Date.parse(raw.expiresAt as string) <= Date.parse(raw.grantedAt as string)) {
    errors.push("expiresAt: must be after grantedAt");
  }
  if (typeof raw.prevHash !== "string" || raw.prevHash.length === 0) {
    errors.push("prevHash: missing or empty (use GENESIS_HASH for the first grant)");
  }
  if (typeof raw.contentHash !== "string" || raw.contentHash.length === 0) {
    errors.push("contentHash: missing or empty");
  }

  // Integrity check — the recorded hash must match the recomputed fingerprint.
  if (errors.length === 0) {
    const recomputed = hashGrant(raw as unknown as Omit<ApprovalGrant, "contentHash">);
    if (recomputed !== raw.contentHash) {
      errors.push(
        `contentHash mismatch — recorded ${String(raw.contentHash)}, recomputed ${recomputed}: the grant was tampered with`,
      );
    }
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, grant: raw as unknown as ApprovalGrant };
}

// ── Ledger parsing + chain verification ─────────────────────────────────────

/** Parse the JSONL grant ledger. Lenient — a line that fails validation is skipped. */
export function parseGrantLedger(text: string): ApprovalGrant[] {
  const out: ApprovalGrant[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateApprovalGrant(parsed);
    if (v.valid) out.push(v.grant);
  }
  return out;
}

/** The outcome of verifying a grant ledger's hash chain. */
export interface ChainVerification {
  /** Whether the chain is intact end-to-end. */
  intact: boolean;
  /** The 0-based index of the first broken link, or `null` when intact. */
  brokenAt: number | null;
  /** Number of grants checked. */
  length: number;
  detail: string;
}

/**
 * Verify a grant ledger's tamper-evident hash chain. Each grant's `prevHash`
 * must equal the previous grant's `contentHash` (the first must be
 * `GENESIS_HASH`), and each `contentHash` must match its recomputed
 * fingerprint. Pure.
 */
export function verifyGrantChain(grants: ApprovalGrant[]): ChainVerification {
  for (let i = 0; i < grants.length; i++) {
    const g = grants[i];
    const recomputed = hashGrant(g);
    if (recomputed !== g.contentHash) {
      return {
        intact: false,
        brokenAt: i,
        length: grants.length,
        detail: `grant ${i} (${g.id}): contentHash does not match — record tampered with`,
      };
    }
    const expectedPrev = i === 0 ? GENESIS_HASH : grants[i - 1].contentHash;
    if (g.prevHash !== expectedPrev) {
      return {
        intact: false,
        brokenAt: i,
        length: grants.length,
        detail: `grant ${i} (${g.id}): prevHash does not link to the previous grant — chain broken`,
      };
    }
  }
  return {
    intact: true,
    brokenAt: null,
    length: grants.length,
    detail:
      grants.length === 0
        ? "no grants — empty ledger"
        : `${grants.length} grant(s) — hash chain intact`,
  };
}

// ── Expiry ──────────────────────────────────────────────────────────────────

/** A grant's lifecycle status, relative to a point in time. */
export type GrantStatus = "active" | "expired";

/** Whether a grant is still within its expiry window at `nowIso`. Pure. */
export function isGrantActive(grant: ApprovalGrant, nowIso: string): boolean {
  return Date.parse(nowIso) < Date.parse(grant.expiresAt);
}

/** A grant's status at `nowIso` — `active` or `expired`. Pure. */
export function grantStatus(grant: ApprovalGrant, nowIso: string): GrantStatus {
  return isGrantActive(grant, nowIso) ? "active" : "expired";
}
