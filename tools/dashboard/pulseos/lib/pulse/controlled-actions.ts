/**
 * PulseOS — Phase 19: the controlled-action allowlist.
 *
 * Phase 12 gave PulseOS a no-op demo action gateway. Phase 19 adds the first
 * **real** controlled actions — but every one is non-destructive, and every run
 * is gated. This module is the pure half: the allowlist, the gate logic, and
 * the audit-record shape.
 *
 * The five hard rules — by construction, not by configuration:
 *
 *   1. **Allowlist only.** A controlled action is a NAME (`git-status`, …) that
 *      resolves to a FIXED `argv` array. There is no command-string field
 *      anywhere — an arbitrary shell command is not representable.
 *   2. **Non-destructive only.** Every allowlist entry is `destructive: false`
 *      and `reversible: true`. No `git push`, no delete, no force, no write
 *      outside regenerable artefacts. A test asserts it.
 *   3. **Approval required.** Real execution needs a valid, active
 *      `ApprovalGrant` (Phase 18) whose `requestedAction` matches.
 *   4. **Kill switch.** When the kill switch is engaged, `evaluateActionGate`
 *      blocks every action — no exception.
 *   5. **Audited.** Every attempt — dry-run, completed, rejected, blocked,
 *      killed — produces an append-only `ControlledActionResult`.
 *
 * The PulseOS web app runs nothing: this module is pure, and the real
 * `execFile` call is in the operator-invoked `pulse-control` CLI.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "no arbitrary shell, no destructive actions, no git push; allowlisted,
 * reversible, dry-runnable, scoped, audited; kill switch + rollback notes").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import { isGrantActive, type ApprovalGrant } from "./approval-bridge";

// ── The allowlist ───────────────────────────────────────────────────────────

/** The 5 controlled action ids — the complete allowlist. Nothing else runs. */
export const CONTROLLED_ACTION_IDS = [
  "git-status",
  "npm-test",
  "npm-build",
  "gitnexus-analyze",
  "pulse-emit",
] as const;
export type ControlledActionId = (typeof CONTROLLED_ACTION_IDS)[number];

/**
 * One allowlisted controlled action. `command` + `args` are a FIXED `argv`
 * pair — the runner uses `execFile` (no shell), so nothing in `args` is ever
 * interpreted by a shell. `destructive` is always `false`.
 */
export interface ControlledActionSpec {
  id: ControlledActionId;
  label: string;
  /** The executable — a fixed program name, never a user string. */
  command: string;
  /** The fixed argument vector — never a shell string, never user input. */
  args: string[];
  /** Always `false` — no allowlisted action destroys data. */
  destructive: false;
  /** Always `true` — every allowlisted action is reversible / regenerable. */
  reversible: true;
  /** What the action does. */
  description: string;
  /** How to undo it / why it needs no undo. */
  rollbackNote: string;
}

/**
 * The controlled-action allowlist. Every entry is a read-only or
 * regenerable-artefact command — no `git push`, no delete, no force, no write
 * to source. Expanding this list is a separate, Codex- and Parth-gated change.
 */
export const CONTROLLED_ACTIONS: Record<ControlledActionId, ControlledActionSpec> = {
  "git-status": {
    id: "git-status",
    label: "git status",
    command: "git",
    args: ["status", "--short", "--branch"],
    destructive: false,
    reversible: true,
    description: "Report the working-tree status — a pure read.",
    rollbackNote: "Read-only — nothing to roll back.",
  },
  "npm-test": {
    id: "npm-test",
    label: "npm test",
    command: "npm",
    args: ["test", "--silent"],
    destructive: false,
    reversible: true,
    description: "Run the PulseOS test suite (vitest).",
    rollbackNote: "No persistent change — vitest writes no artefact.",
  },
  "npm-build": {
    id: "npm-build",
    label: "npm run build",
    command: "npm",
    args: ["run", "build", "--silent"],
    destructive: false,
    reversible: true,
    description: "Build the PulseOS dashboard (writes .next/).",
    rollbackNote: ".next/ is a regenerable build artefact — rebuild to restore.",
  },
  "gitnexus-analyze": {
    id: "gitnexus-analyze",
    label: "npx gitnexus analyze",
    command: "npx",
    args: ["gitnexus", "analyze"],
    destructive: false,
    reversible: true,
    description: "Re-index the repo with GitNexus (writes .gitnexus/).",
    rollbackNote: ".gitnexus/ is a regenerable index — re-analyze to restore.",
  },
  "pulse-emit": {
    id: "pulse-emit",
    label: "pulse event emit (usage)",
    command: "node",
    args: ["scripts/pulse-emit.mjs", "--help"],
    destructive: false,
    reversible: true,
    description: "Invoke the pulse-emit CLI in its usage mode — emits nothing.",
    rollbackNote: "Usage mode appends nothing — nothing to roll back.",
  },
};

const CONTROLLED_ACTION_ID_SET: ReadonlySet<string> = new Set(CONTROLLED_ACTION_IDS);

/** Whether `id` is one of the 5 allowlisted controlled actions. */
export function isControlledAction(id: string): id is ControlledActionId {
  return CONTROLLED_ACTION_ID_SET.has(id);
}

/** Resolve an action id to its spec, or `null` when it is not allowlisted. */
export function resolveControlledAction(id: string): ControlledActionSpec | null {
  return isControlledAction(id) ? CONTROLLED_ACTIONS[id] : null;
}

// ── The gate ────────────────────────────────────────────────────────────────

/** What the runner is asking the gate to authorise. */
export interface ActionGateInput {
  actionId: string;
  /** Whether the kill switch is engaged (the CLI reads `.pulseos/KILL`). */
  killSwitchEngaged: boolean;
  /** Whether the operator passed `--execute` (real run) or wants a dry run. */
  execute: boolean;
  /** The `ApprovalGrant` supplied for a real run, or `null`. */
  grant: ApprovalGrant | null;
  /** Current time (ISO-8601) — used for the grant's expiry check. */
  nowIso: string;
}

/** The gate's decision — whether the action may run, and the honest reason. */
export interface ActionGateDecision {
  /** Whether a REAL execution is authorised. A dry run is always allowed for an allowlisted action. */
  allowed: boolean;
  /** `dry-run` when execute was not requested or the action is only previewed. */
  mode: "dry-run" | "execute";
  reason: string;
}

/**
 * Evaluate the controlled-action gate. Pure. The order of checks is the order
 * of the safety rules: allowlist → kill switch → execute-requested → approval
 * grant (present, active, matching). A failure at any step yields
 * `allowed: false` with the reason; only an all-clear yields `execute`.
 */
export function evaluateActionGate(input: ActionGateInput): ActionGateDecision {
  const { actionId, killSwitchEngaged, execute, grant, nowIso } = input;

  if (!isControlledAction(actionId)) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: `"${actionId}" is not in the controlled-action allowlist — no arbitrary command runs`,
    };
  }
  if (killSwitchEngaged) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: "kill switch is engaged — all controlled actions are blocked",
    };
  }
  if (!execute) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: "dry-run — `--execute` was not requested; the command was previewed, not run",
    };
  }
  if (grant === null) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: "no approval grant — a real run needs a valid, active ApprovalGrant",
    };
  }
  if (grant.requestedAction !== actionId) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: `grant authorises "${grant.requestedAction}", not "${actionId}" — mismatch`,
    };
  }
  if (!isGrantActive(grant, nowIso)) {
    return {
      allowed: false,
      mode: "dry-run",
      reason: `grant ${grant.id} has expired — a real run needs an active grant`,
    };
  }
  return {
    allowed: true,
    mode: "execute",
    reason: `authorised — allowlisted, kill switch clear, grant ${grant.id} active`,
  };
}

// ── The audit record ────────────────────────────────────────────────────────

/**
 * A controlled-action attempt's outcome:
 *  - `dry-run`   — previewed, not run.
 *  - `completed` — executed; the command finished (see `exitCode`).
 *  - `rejected`  — the gate refused (bad action, no/expired/mismatched grant).
 *  - `blocked`   — the kill switch was engaged.
 *  - `killed`    — the run hit its timeout and was terminated.
 */
export const CONTROL_STATUSES = ["dry-run", "completed", "rejected", "blocked", "killed"] as const;
export type ControlStatus = (typeof CONTROL_STATUSES)[number];

/**
 * One controlled-action attempt — an append-only AUDIT record. A SEPARATE local
 * shape — never a `PulseEvent`, `ApprovalIntent`, `ActionRequest`, or
 * `ApprovalGrant`.
 */
export interface ControlledActionResult {
  id: string;
  actionId: string;
  /** The fixed command line that was (or would be) run — for the audit trail. */
  commandLine: string;
  status: ControlStatus;
  /** The process exit code when `completed`/`killed`; `null` otherwise. */
  exitCode: number | null;
  /** A bounded, redacted summary of the command output. */
  outputSummary: string;
  /** The `ApprovalGrant` id that authorised a real run, or `null`. */
  grantId: string | null;
  /** An honest one-line account of what happened. */
  detail: string;
  /** Wall-clock duration (ms); 0 for a dry run / rejection. */
  durationMs: number;
  /** ISO-8601 — when the attempt ran. */
  ranAt: string;
}

/** The exact set of allowed `ControlledActionResult` keys. */
export const CONTROL_RESULT_KEYS = [
  "id",
  "actionId",
  "commandLine",
  "status",
  "exitCode",
  "outputSummary",
  "grantId",
  "detail",
  "durationMs",
  "ranAt",
] as const;

/**
 * Keys a `ControlledActionResult` must NEVER carry — including any field that
 * would smuggle in an arbitrary command (`command`, `cmd`, `shell`, `argv`, …).
 */
export const FORBIDDEN_CONTROL_KEYS = [
  "command",
  "cmd",
  "shell",
  "exec",
  "spawn",
  "eval",
  "argv",
  "script",
  "env",
  "dispatch",
  "callback",
  "webhook",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
] as const;

const FORBIDDEN_CONTROL_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_CONTROL_KEYS);
const CONTROL_RESULT_KEY_SET: ReadonlySet<string> = new Set(CONTROL_RESULT_KEYS);
const CONTROL_STATUS_SET: ReadonlySet<string> = new Set(CONTROL_STATUSES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export type ControlResultValidation =
  | { valid: true; result: ControlledActionResult }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `ControlledActionResult`: shape, the forbidden-key
 * guard, and the allowlist invariant — `actionId` must be one of the 5.
 */
export function validateControlledActionResult(raw: unknown): ControlResultValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["controlled-action result is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_CONTROL_KEY_SET.has(lower)) {
      errors.push(`${key}: imperative/command/secret key forbidden — actions run from the allowlist only`);
    } else if (!CONTROL_RESULT_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 10 ControlledActionResult fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.actionId !== "string" || !CONTROLLED_ACTION_ID_SET.has(raw.actionId)) {
    errors.push("actionId: not one of the 5 allowlisted controlled actions");
  }
  if (typeof raw.commandLine !== "string" || raw.commandLine.length === 0) {
    errors.push("commandLine: missing or empty");
  }
  if (typeof raw.status !== "string" || !CONTROL_STATUS_SET.has(raw.status)) {
    errors.push("status: not one of dry-run/completed/rejected/blocked/killed");
  }
  if (raw.exitCode !== null && (typeof raw.exitCode !== "number" || !Number.isInteger(raw.exitCode))) {
    errors.push("exitCode: must be an integer or null");
  }
  if (typeof raw.outputSummary !== "string") {
    errors.push("outputSummary: missing (use an empty string when none)");
  }
  if (raw.grantId !== null && (typeof raw.grantId !== "string" || raw.grantId.length === 0)) {
    errors.push("grantId: must be a non-empty string or null");
  }
  if (typeof raw.detail !== "string") errors.push("detail: missing");
  if (typeof raw.durationMs !== "number" || raw.durationMs < 0) {
    errors.push("durationMs: not a non-negative number");
  }
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt as string))) {
    errors.push("ranAt: missing or not an ISO-8601 timestamp");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, result: raw as unknown as ControlledActionResult };
}

/**
 * Parse the JSONL controlled-action log (`.pulseos/control-log.jsonl`).
 * Read-only and lenient — a line that does not parse, or fails validation, is
 * skipped. Pure.
 */
export function parseControlLog(text: string): ControlledActionResult[] {
  const out: ControlledActionResult[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateControlledActionResult(parsed);
    if (v.valid) out.push(v.result);
  }
  return out;
}
