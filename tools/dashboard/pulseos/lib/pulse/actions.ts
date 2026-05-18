/**
 * PulseOS — Phase 11: controlled action gateway — schema + registry.
 *
 * Phase 11 defines, in code, the *shape* of the controlled action layer: the
 * `ActionRequest` / `ActionResult` records and an **allowlist-only registry**
 * of the actions PulseOS may ever run. It is design made concrete — there is
 * **no executor here**. The executor (`action-gateway.ts`) is Phase 12.
 *
 * Hard boundaries baked into this module:
 *   - The registry is a **fixed allowlist** of 3 demo actions. There is no
 *     arbitrary command runner — an action is a *name*, never a command string.
 *   - Every registered action declares `sideEffect: "none"` — the demo actions
 *     are no-ops that produce a descriptive result and nothing else.
 *   - `ACTION_TYPES` is a SEPARATE vocabulary from `PulseEvent`'s 15 event
 *     types — running an action never creates or expands a `PulseEvent`.
 *   - Action params are scalar-only and reject imperative/authority/secret
 *     keys — an action request describes intent; it never carries a command.
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

// ── Action vocabulary ───────────────────────────────────────────────────────

/**
 * The complete allowlist of action types PulseOS may run. Three no-op demo
 * actions — nothing else. Expanding this list is a separate, Parth-gated,
 * Codex-reviewed decision (codex-review-phases-10-12-implementation.md).
 */
export const ACTION_TYPES = [
  "emit_event",
  "dry_run_notification_preview",
  "record_mock_decision",
] as const;
export type ActionType = (typeof ACTION_TYPES)[number];

/** Result status — an action either completed or was rejected. Nothing else. */
export const ACTION_STATUSES = ["completed", "rejected"] as const;
export type ActionStatus = (typeof ACTION_STATUSES)[number];

/** A scalar — the only thing an action param value may be. */
export type ActionParamValue = string | number | boolean;

// ── Registry ────────────────────────────────────────────────────────────────

/** One allowlisted action's specification. Metadata only — no handler here. */
export interface ActionSpec {
  type: ActionType;
  label: string;
  /** Always `"none"` — the demo actions are no-ops. The type permits no other. */
  sideEffect: "none";
  /** An honest description of what the action does, and what it does not do. */
  semantics: string;
}

/**
 * The action registry — the allowlist. `runAction` (Phase 12) consults this
 * before doing anything; an action absent from the registry is rejected
 * before validation or execution. Every entry is a `sideEffect: "none"` no-op:
 * no shell, no network, no git, no filesystem write, no browser.
 */
export const ACTION_REGISTRY: Record<ActionType, ActionSpec> = {
  emit_event: {
    type: "emit_event",
    label: "Emit event (dry-run validate)",
    sideEffect: "none",
    semantics:
      "Dry-run only: previews whether the request params would form an emittable " +
      "event and reports the verdict. Appends nothing — `pulse-emit` stays the " +
      "only event-log writer, and it stays manual.",
  },
  dry_run_notification_preview: {
    type: "dry_run_notification_preview",
    label: "Dry-run notification preview",
    sideEffect: "none",
    semantics:
      "Renders the one-line notification summary the request describes. Sends " +
      "nothing — there is no channel, no OpenClaw, no network.",
  },
  record_mock_decision: {
    type: "record_mock_decision",
    label: "Record mock decision",
    sideEffect: "none",
    semantics:
      "Describes a mock approval decision for a demo. Writes nothing to the " +
      "approval ledger, and cannot decide the approval that authorised it.",
  },
};

const ACTION_TYPE_SET: ReadonlySet<string> = new Set(ACTION_TYPES);

/** Whether `name` is an allowlisted action type. The allowlist gate. */
export function isAllowedAction(name: string): boolean {
  return ACTION_TYPE_SET.has(name);
}

// ── Records ─────────────────────────────────────────────────────────────────

/**
 * A request to run one action. `action` is typed as `string` (not
 * `ActionType`) on purpose: an unknown action name must be *representable* so
 * the gateway can reject it explicitly rather than the type system hiding it.
 */
export interface ActionRequest {
  id: string;
  task_id: string;
  /** Must reference an `approved` `ApprovalIntent` — checked by the gateway. */
  approval_id: string;
  /** The action name — validated against the allowlist by the gateway. */
  action: string;
  /** Scalar-only params; imperative/authority/secret keys are rejected. */
  params: Record<string, ActionParamValue>;
  /** ISO-8601 — when the request was made. */
  requested_at: string;
}

/**
 * The outcome of a gateway run. `action` is `string` so a *rejected* unknown
 * action is still recordable. An `ActionResult` is a separate local record —
 * never a `PulseEvent`; the action lifecycle lives in
 * `.pulseos/action-results.jsonl`, not in the event schema.
 */
export interface ActionResult {
  id: string;
  request_id: string;
  approval_id: string;
  action: string;
  status: ActionStatus;
  /** A human-readable account of what happened (or why it was rejected). */
  detail: string;
  /** ISO-8601 — when the gateway ran. */
  ran_at: string;
}

/** The exact set of allowed `ActionRequest` keys — anything else is rejected. */
export const ACTION_REQUEST_KEYS = [
  "id",
  "task_id",
  "approval_id",
  "action",
  "params",
  "requested_at",
] as const;

/**
 * Keys an action's `params` must NEVER carry. An action request describes
 * intent — it never carries a command, a credential, or authority to act.
 * Mirrors `schema.ts` `FORBIDDEN_PAYLOAD_KEYS` / `approvals.ts`
 * `FORBIDDEN_APPROVAL_KEYS`.
 */
export const FORBIDDEN_ACTION_PARAM_KEYS = [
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

const FORBIDDEN_ACTION_PARAM_KEY_SET: ReadonlySet<string> = new Set(
  FORBIDDEN_ACTION_PARAM_KEYS,
);
const ACTION_REQUEST_KEY_SET: ReadonlySet<string> = new Set(ACTION_REQUEST_KEYS);

// ── Validation ──────────────────────────────────────────────────────────────

export type ActionRequestValidation =
  | { valid: true; request: ActionRequest }
  | { valid: false; errors: string[] };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate a raw value as an `ActionRequest`. Collects every problem found.
 *
 * Note: an **unknown action name is NOT rejected here** — `validateActionRequest`
 * checks shape and params only. The allowlist check (`isAllowedAction`) is the
 * gateway's first gate, so an unknown action is rejected *with a recorded
 * `ActionResult`* rather than silently failing validation.
 */
export function validateActionRequest(raw: unknown): ActionRequestValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["action request is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    if (!ACTION_REQUEST_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 6 ActionRequest fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.task_id !== "string" || raw.task_id.length === 0) {
    errors.push("task_id: missing or not a non-empty string");
  }
  if (typeof raw.approval_id !== "string" || raw.approval_id.length === 0) {
    errors.push("approval_id: missing or not a non-empty string");
  }
  if (typeof raw.action !== "string" || raw.action.length === 0) {
    errors.push("action: missing or not a non-empty string");
  }
  if (typeof raw.requested_at !== "string" || Number.isNaN(Date.parse(raw.requested_at as string))) {
    errors.push("requested_at: missing or not an ISO-8601 timestamp");
  }

  if (!isPlainObject(raw.params)) {
    errors.push("params: missing or not an object");
  } else {
    for (const [key, value] of Object.entries(raw.params)) {
      if (FORBIDDEN_ACTION_PARAM_KEY_SET.has(key.toLowerCase())) {
        errors.push(
          `params.${key}: imperative/authority/secret key forbidden — an action request describes intent, never a command`,
        );
      }
      const t = typeof value;
      if (t !== "string" && t !== "number" && t !== "boolean") {
        errors.push(`params.${key}: must be a scalar (string/number/boolean)`);
      }
    }
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, request: raw as unknown as ActionRequest };
}
