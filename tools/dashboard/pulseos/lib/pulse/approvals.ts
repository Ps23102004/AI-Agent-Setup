/**
 * PulseOS — Phase 10: approval capture.
 *
 * Phase 10 lets PulseOS *capture* an approval **intent** — "a human was asked
 * to approve X; the decision is pending / approved / rejected / expired" — into
 * a local, append-only, git-ignored ledger. It is capture, NOT release:
 *
 *   - An `ApprovalIntent` is a SEPARATE local record type — never a
 *     `PulseEvent` (changing `PulseEvent` is HIGH risk — Codex/GitNexus).
 *   - An approval **never executes anything**. It records a human's stated
 *     intent; releasing work is the Phase 11/12 action layer, gated separately.
 *   - The ledger is append-only. A decision is a NEW record with the same
 *     `id`; `foldApprovalLedger` reduces same-id records to the latest state.
 *   - No inbound channel feeds a decision: no phone reply, no remote control.
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

// ── Enumerations ────────────────────────────────────────────────────────────

/** The approval lifecycle states. */
export const APPROVAL_STATUSES = ["pending", "approved", "rejected", "expired"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

/** Risk levels — aligned with the `gitnexus.analysis` risk vocabulary. */
export const APPROVAL_RISKS = ["low", "medium", "high", "critical"] as const;
export type ApprovalRisk = (typeof APPROVAL_RISKS)[number];

/** Bound on the human-readable summary. */
export const APPROVAL_SUMMARY_MAX = 240;

// ── Record ──────────────────────────────────────────────────────────────────

/**
 * One approval intent — a record that a human was asked to approve something.
 * It is a SEPARATE local shape from `PulseEvent`. It carries no executable
 * field: `requested_action` is a *name* a human reads, never a command.
 */
export interface ApprovalIntent {
  /** Stable id — the ledger folds same-id records to the latest state. */
  id: string;
  /** The run this approval belongs to. */
  task_id: string;
  /** The name of the action being approved — a label, never a command string. */
  requested_action: string;
  /** Short human-readable description — at most `APPROVAL_SUMMARY_MAX` chars. */
  summary: string;
  risk: ApprovalRisk;
  status: ApprovalStatus;
  /** ISO-8601 — when the intent was raised. */
  created_at: string;
  /** ISO-8601 — when it was decided/expired. Absent while `pending`. */
  decided_at?: string;
  /** Who decided. Present for `approved`/`rejected`; absent while `pending`. */
  decided_by?: string;
}

/** The exact set of allowed `ApprovalIntent` keys — anything else is rejected. */
export const APPROVAL_KEYS = [
  "id",
  "task_id",
  "requested_action",
  "summary",
  "risk",
  "status",
  "created_at",
  "decided_at",
  "decided_by",
] as const;

/**
 * Keys an approval record must NEVER carry. An approval *describes a request
 * for a human decision* — it never carries a command, a credential, or
 * authority to act. Mirrors the spirit of `schema.ts` `FORBIDDEN_PAYLOAD_KEYS`.
 */
export const FORBIDDEN_APPROVAL_KEYS = [
  "command",
  "cmd",
  "shell",
  "exec",
  "spawn",
  "run",
  "script",
  "eval",
  "token",
  "secret",
  "password",
  "apikey",
  "api_key",
  "privatekey",
  "private_key",
  "credential",
  "webhook",
  "callback",
  "dispatch",
] as const;

const FORBIDDEN_APPROVAL_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_APPROVAL_KEYS);
const APPROVAL_KEY_SET: ReadonlySet<string> = new Set(APPROVAL_KEYS);
const APPROVAL_STATUS_SET: ReadonlySet<string> = new Set(APPROVAL_STATUSES);
const APPROVAL_RISK_SET: ReadonlySet<string> = new Set(APPROVAL_RISKS);

// ── Validation ──────────────────────────────────────────────────────────────

export type ApprovalValidation =
  | { valid: true; intent: ApprovalIntent }
  | { valid: false; errors: string[] };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate a raw value as an `ApprovalIntent`. Collects every problem found.
 *
 * Enforces, beyond a shape check:
 *  - **forbidden keys** — any imperative/authority/secret key is rejected;
 *  - **unknown keys** — only the 9 `APPROVAL_KEYS` are allowed;
 *  - **status consistency** — `pending` carries no decision fields;
 *    `approved`/`rejected` require both `decided_at` and `decided_by`;
 *    `expired` requires `decided_at`.
 */
export function validateApprovalIntent(raw: unknown): ApprovalValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["approval is not an object"] };
  }

  // Key guards first — applies to every key, known or extra.
  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_APPROVAL_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/authority/secret key forbidden — an approval records a request, never a command`,
      );
    } else if (!APPROVAL_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 9 ApprovalIntent fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.task_id !== "string" || raw.task_id.length === 0) {
    errors.push("task_id: missing or not a non-empty string");
  }
  if (typeof raw.requested_action !== "string" || raw.requested_action.length === 0) {
    errors.push("requested_action: missing or not a non-empty string");
  }
  if (typeof raw.summary !== "string" || raw.summary.length === 0) {
    errors.push("summary: missing or empty");
  } else if (raw.summary.length > APPROVAL_SUMMARY_MAX) {
    errors.push(`summary: longer than ${APPROVAL_SUMMARY_MAX} chars`);
  }
  if (typeof raw.risk !== "string" || !APPROVAL_RISK_SET.has(raw.risk)) {
    errors.push("risk: missing or not one of low/medium/high/critical");
  }
  if (typeof raw.status !== "string" || !APPROVAL_STATUS_SET.has(raw.status)) {
    errors.push("status: missing or not one of pending/approved/rejected/expired");
  }
  if (typeof raw.created_at !== "string" || Number.isNaN(Date.parse(raw.created_at as string))) {
    errors.push("created_at: missing or not an ISO-8601 timestamp");
  }
  if (raw.decided_at !== undefined) {
    if (typeof raw.decided_at !== "string" || Number.isNaN(Date.parse(raw.decided_at))) {
      errors.push("decided_at: not an ISO-8601 timestamp");
    }
  }
  if (raw.decided_by !== undefined && (typeof raw.decided_by !== "string" || raw.decided_by.length === 0)) {
    errors.push("decided_by: not a non-empty string");
  }

  // Status consistency — a pending intent has no decision; a decided one does.
  if (raw.status === "pending") {
    if (raw.decided_at !== undefined) errors.push("pending: must not carry decided_at");
    if (raw.decided_by !== undefined) errors.push("pending: must not carry decided_by");
  } else if (raw.status === "approved" || raw.status === "rejected") {
    if (raw.decided_at === undefined) errors.push(`${raw.status}: requires decided_at`);
    if (raw.decided_by === undefined) errors.push(`${raw.status}: requires decided_by`);
  } else if (raw.status === "expired") {
    if (raw.decided_at === undefined) errors.push("expired: requires decided_at (the expiry time)");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, intent: raw as unknown as ApprovalIntent };
}

// ── Ledger parsing + folding ────────────────────────────────────────────────

/** A ledger line that failed to parse or validate. */
export interface InvalidApprovalLine {
  line: number;
  raw: string;
  errors: string[];
}

export interface ParsedApprovalLedger {
  /** Valid records, in file order (append order). */
  records: ApprovalIntent[];
  invalid: InvalidApprovalLine[];
}

/** Parse a JSONL approval ledger. Blank lines skipped; invalid lines surfaced. */
export function parseApprovalLedger(text: string): ParsedApprovalLedger {
  const records: ApprovalIntent[] = [];
  const invalid: InvalidApprovalLine[] = [];

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim().length === 0) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      invalid.push({ line: i + 1, raw, errors: [`not valid JSON: ${(err as Error).message}`] });
      continue;
    }
    const result = validateApprovalIntent(parsed);
    if (result.valid) records.push(result.intent);
    else invalid.push({ line: i + 1, raw, errors: result.errors });
  }

  return { records, invalid };
}

/**
 * Fold an append-only ledger to current state: the **last** record for each
 * `id` wins. Returns one `ApprovalIntent` per distinct id, in first-seen order.
 * Pure — the ledger file is never edited; a decision is always a new append.
 */
export function foldApprovalLedger(records: ApprovalIntent[]): ApprovalIntent[] {
  const latest = new Map<string, ApprovalIntent>();
  const order: string[] = [];
  for (const rec of records) {
    if (!latest.has(rec.id)) order.push(rec.id);
    latest.set(rec.id, rec);
  }
  return order.map((id) => latest.get(id) as ApprovalIntent);
}

/** Sort weight per status — runs needing attention come first. */
const APPROVAL_STATUS_ORDER: Record<ApprovalStatus, number> = {
  pending: 0,
  approved: 1,
  rejected: 2,
  expired: 3,
};

/**
 * Derive the approval queue: the folded ledger, ordered pending-first (needs a
 * decision), then by most-recent activity. Pure.
 */
export function deriveApprovalQueue(records: ApprovalIntent[]): ApprovalIntent[] {
  return foldApprovalLedger(records).sort((a, b) => {
    const byStatus = APPROVAL_STATUS_ORDER[a.status] - APPROVAL_STATUS_ORDER[b.status];
    if (byStatus !== 0) return byStatus;
    const at = a.decided_at ?? a.created_at;
    const bt = b.decided_at ?? b.created_at;
    return bt.localeCompare(at);
  });
}
