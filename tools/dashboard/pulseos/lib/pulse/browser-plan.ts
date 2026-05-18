/**
 * PulseOS — Phase 21: the browser-planning layer.
 *
 * Phase 21 is **planning only**. PulseOS can record and display a `BrowserPlan`
 * — a proposal to do ONE read-only thing in a browser — but it never opens a
 * browser, never drives Autobrowse, and never executes a plan.
 *
 * The boundaries — by construction, not by configuration:
 *
 *   - A `BrowserPlan` proposes exactly ONE action, and that action must be one
 *     of the 4 READ-ONLY kinds (`navigate` / `read-page` / `screenshot` /
 *     `extract-text`). `login`, `submit`, `purchase`, `fill-form`, `delete`, …
 *     are NOT representable as a `proposedAction` — validation rejects them.
 *   - `targetUrl` must be an `http`/`https` URL. `javascript:`, `file:`, and
 *     `data:` URLs are rejected.
 *   - `approvalStatus` starts `unreviewed`; nothing auto-approves a plan, and
 *     even an `approved` plan executes nothing — there is no executor here.
 *   - This module imports nothing from `actions`, `action-gateway`,
 *     `controlled-actions`, or any browser driver. A plan can never become a
 *     run.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "planning only by default; no browser action execution from PulseOS;
 * Autobrowse stays human-gated, one-action max, no login/payment surfaces").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

// ── Read-only action kinds ──────────────────────────────────────────────────

/** The 4 read-only browser action kinds a plan may propose. Nothing else. */
export const BROWSER_ACTION_KINDS = [
  "navigate",
  "read-page",
  "screenshot",
  "extract-text",
] as const;
export type BrowserActionKind = (typeof BROWSER_ACTION_KINDS)[number];

/**
 * Action words a plan must NEVER propose or smuggle in — every one mutates
 * state, authenticates, or pays. A plan that names one of these as its
 * `proposedAction` is rejected; they are also forbidden as record keys.
 */
export const FORBIDDEN_BROWSER_ACTIONS = [
  "login",
  "signin",
  "sign-in",
  "submit",
  "purchase",
  "buy",
  "checkout",
  "pay",
  "payment",
  "order",
  "fill-form",
  "fill",
  "type",
  "click",
  "delete",
  "upload",
  "download",
  "post",
  "transfer",
] as const;

/** A plan's risk classification. */
export const PLAN_RISKS = ["low", "medium", "high"] as const;
export type PlanRisk = (typeof PLAN_RISKS)[number];

/** A plan's manual review status — a plan is never auto-approved. */
export const PLAN_APPROVAL_STATUSES = ["unreviewed", "approved", "rejected"] as const;
export type PlanApprovalStatus = (typeof PLAN_APPROVAL_STATUSES)[number];

// ── The plan record ─────────────────────────────────────────────────────────

/**
 * One browser plan — an append-only PROPOSAL record. It describes a single
 * read-only browser action a human might run elsewhere; PulseOS only records
 * and displays it. A SEPARATE local shape — never a `PulseEvent`,
 * `ApprovalIntent`, `ActionRequest`, or `ControlledActionResult`.
 */
export interface BrowserPlan {
  id: string;
  taskId: string;
  /** What the operator wants to learn — a description, never an instruction. */
  intent: string;
  /** The `http`/`https` URL the plan targets. */
  targetUrl: string;
  /** The ONE read-only action proposed. */
  proposedAction: BrowserActionKind;
  risk: PlanRisk;
  /** Why the plan is scoped safely / what it is for. */
  rationale: string;
  /** Manual review status. `unreviewed` until a human decides; never auto-set. */
  approvalStatus: PlanApprovalStatus;
  /** ISO-8601 — when the plan was recorded. */
  createdAt: string;
}

/** The exact set of allowed `BrowserPlan` keys — anything else is rejected. */
export const BROWSER_PLAN_KEYS = [
  "id",
  "taskId",
  "intent",
  "targetUrl",
  "proposedAction",
  "risk",
  "rationale",
  "approvalStatus",
  "createdAt",
] as const;

/** Imperative/secret keys a plan must never carry. */
export const FORBIDDEN_PLAN_KEYS = [
  "command",
  "cmd",
  "exec",
  "run",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "execute",
  "navigateto",
  "credentials",
  "token",
  "secret",
  "apikey",
  "api_key",
  "password",
  ...FORBIDDEN_BROWSER_ACTIONS,
] as const;

const BROWSER_ACTION_KIND_SET: ReadonlySet<string> = new Set(BROWSER_ACTION_KINDS);
const FORBIDDEN_BROWSER_ACTION_SET: ReadonlySet<string> = new Set(FORBIDDEN_BROWSER_ACTIONS);
const FORBIDDEN_PLAN_KEY_SET: ReadonlySet<string> = new Set(
  FORBIDDEN_PLAN_KEYS.map((k) => k.toLowerCase()),
);
const BROWSER_PLAN_KEY_SET: ReadonlySet<string> = new Set(BROWSER_PLAN_KEYS);
const PLAN_RISK_SET: ReadonlySet<string> = new Set(PLAN_RISKS);
const PLAN_APPROVAL_SET: ReadonlySet<string> = new Set(PLAN_APPROVAL_STATUSES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Whether `url` is a plain `http`/`https` URL — no `javascript:`/`file:`/`data:`. */
export function isSafeHttpUrl(url: string): boolean {
  if (!/^https?:\/\//i.test(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

// ── URL concern flagging (advisory) ─────────────────────────────────────────

/** Host/path fragments that mark a URL as a sensitive surface. */
const SENSITIVE_URL_HINTS = [
  "login",
  "signin",
  "sign-in",
  "checkout",
  "payment",
  "billing",
  "account",
  "admin",
  "password",
  "oauth",
];

/**
 * Flag whether a URL looks like a sensitive surface — login, payment, admin.
 * Advisory only: the plan is still read-only, but the display warns the
 * operator to review carefully. Pure.
 */
export function flagUrlConcern(url: string): { sensitive: boolean; note: string } {
  const lower = url.toLowerCase();
  const hit = SENSITIVE_URL_HINTS.find((h) => lower.includes(h));
  return hit
    ? {
        sensitive: true,
        note: `URL mentions "${hit}" — a sensitive surface; a read-only plan still applies, but review carefully`,
      }
    : { sensitive: false, note: "no sensitive-surface hints in the URL" };
}

// ── Validation ──────────────────────────────────────────────────────────────

export type BrowserPlanValidation =
  | { valid: true; plan: BrowserPlan }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `BrowserPlan`: shape, the forbidden-key guard
 * (which includes every mutating action word), the read-only-action invariant
 * (`proposedAction` must be one of the 4 read-only kinds), and the safe-URL
 * rule (`http`/`https` only).
 */
export function validateBrowserPlan(raw: unknown): BrowserPlanValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["browser plan is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_PLAN_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/mutating/secret key forbidden — a browser plan proposes one read-only action only`,
      );
    } else if (!BROWSER_PLAN_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 9 BrowserPlan fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or empty");
  }
  if (typeof raw.intent !== "string" || raw.intent.length === 0) {
    errors.push("intent: missing or empty");
  }
  if (typeof raw.targetUrl !== "string" || !isSafeHttpUrl(raw.targetUrl)) {
    errors.push("targetUrl: missing or not a plain http/https URL");
  }
  if (typeof raw.proposedAction !== "string") {
    errors.push("proposedAction: missing");
  } else if (FORBIDDEN_BROWSER_ACTION_SET.has(raw.proposedAction.toLowerCase())) {
    errors.push(
      `proposedAction: "${raw.proposedAction}" is a mutating/auth/payment action — forbidden; only read-only actions may be planned`,
    );
  } else if (!BROWSER_ACTION_KIND_SET.has(raw.proposedAction)) {
    errors.push(
      `proposedAction: not one of the 4 read-only kinds (${BROWSER_ACTION_KINDS.join(", ")})`,
    );
  }
  if (typeof raw.risk !== "string" || !PLAN_RISK_SET.has(raw.risk)) {
    errors.push("risk: not one of low/medium/high");
  }
  if (typeof raw.rationale !== "string" || raw.rationale.length === 0) {
    errors.push("rationale: missing or empty");
  }
  if (typeof raw.approvalStatus !== "string" || !PLAN_APPROVAL_SET.has(raw.approvalStatus)) {
    errors.push("approvalStatus: not one of unreviewed/approved/rejected");
  }
  if (typeof raw.createdAt !== "string" || Number.isNaN(Date.parse(raw.createdAt as string))) {
    errors.push("createdAt: missing or not an ISO-8601 timestamp");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, plan: raw as unknown as BrowserPlan };
}

/**
 * Parse the JSONL browser-plan log (`.pulseos/browser-plans.jsonl`). Read-only
 * and lenient — a line that does not parse, or fails validation, is skipped.
 * Pure.
 */
export function parseBrowserPlanLog(text: string): BrowserPlan[] {
  const out: BrowserPlan[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateBrowserPlan(parsed);
    if (v.valid) out.push(v.plan);
  }
  return out;
}
