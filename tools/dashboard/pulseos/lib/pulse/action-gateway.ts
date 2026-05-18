/**
 * PulseOS — Phase 12: the safe action execution prototype.
 *
 * `runAction` is the gateway executor. It runs ONE of the three allowlisted
 * no-op demo actions — and only when every gate clears:
 *
 *   1. shape + param guard — `validateActionRequest`
 *   2. allowlist gate      — `isAllowedAction`
 *   3. approval gate       — an `approved` `ApprovalIntent` whose
 *                            `requested_action` matches the request's `action`
 *   4. demo handler        — a PURE no-op that produces a `detail` string
 *
 * What it can NEVER do — by construction, not by configuration:
 *   - run a shell command, spawn a process, or open a PTY;
 *   - touch the network, git, or any file (it is a pure function — it returns
 *     an `ActionResult`; the CLI is what appends it to `.pulseos/`);
 *   - run anything not in `ACTION_REGISTRY`;
 *   - run anything without a matching `approved` `ApprovalIntent`.
 *
 * `runAction` is pure and deterministic: `ranAt` is passed in, not read from
 * the clock, so it is fully unit-testable.
 */

import {
  ACTION_STATUSES,
  isAllowedAction,
  validateActionRequest,
  type ActionRequest,
  type ActionResult,
  type ActionStatus,
} from "./actions";
import type { ApprovalIntent } from "./approvals";

const ACTION_STATUS_SET: ReadonlySet<string> = new Set(ACTION_STATUSES);

/** Build an `ActionResult`. The id is derived from the request — `res:<id>`. */
function makeResult(
  request: { id?: unknown; approval_id?: unknown; action?: unknown },
  status: ActionStatus,
  detail: string,
  ranAt: string,
): ActionResult {
  const requestId = typeof request.id === "string" && request.id.length > 0 ? request.id : "unknown";
  return {
    id: `res:${requestId}`,
    request_id: requestId,
    approval_id: typeof request.approval_id === "string" ? request.approval_id : "",
    action: typeof request.action === "string" ? request.action : "",
    status,
    detail,
    ran_at: ranAt,
  };
}

/**
 * The three demo handlers. Each is a PURE no-op: it inspects `request.params`
 * and returns a `{ ok, detail }` — it performs no I/O, runs no command, and
 * has no side effect of any kind.
 */
function runDemoHandler(request: ActionRequest): { ok: boolean; detail: string } {
  switch (request.action) {
    case "emit_event": {
      // Dry-run validate only — previews emittability, appends nothing.
      const n = Object.keys(request.params).length;
      return {
        ok: true,
        detail:
          `dry-run validate: candidate event params are scalar and carry no ` +
          `forbidden keys (${n} param${n === 1 ? "" : "s"}) — would be emittable. ` +
          `Nothing was appended; pulse-emit stays the only event-log writer.`,
      };
    }
    case "dry_run_notification_preview": {
      const title = String(request.params.title ?? "notification");
      return {
        ok: true,
        detail: `dry-run preview: [mock] ${title} — rendered; nothing was sent.`,
      };
    }
    case "record_mock_decision": {
      // Guard: a demo decision may never decide the approval that authorised it.
      const target = String(request.params.target_approval ?? "");
      if (target.length > 0 && target === request.approval_id) {
        return {
          ok: false,
          detail:
            `record_mock_decision may not decide its own authorising approval ` +
            `(${request.approval_id}) — self-authorisation is forbidden.`,
        };
      }
      const decision = String(request.params.decision ?? "noted");
      return {
        ok: true,
        detail:
          `mock decision recorded (demo): "${decision}"` +
          `${target.length > 0 ? ` for ${target}` : ""} — the approval ledger was not written.`,
      };
    }
    default:
      // Unreachable — the allowlist gate runs before this. Defensive.
      return { ok: false, detail: `no handler for action "${request.action}"` };
  }
}

/**
 * Run one action through the gateway. Returns an `ActionResult` — `completed`
 * or `rejected`, always with a reason. Pure: no I/O; the caller (the
 * `pulse-action` CLI) is what appends the result to `.pulseos/action-results.jsonl`.
 *
 * Rejection reasons, in order: invalid request shape/params; unknown action;
 * no such approval; approval not `approved`; approval/action mismatch;
 * handler-level guard (e.g. self-authorisation).
 */
export function runAction(
  request: ActionRequest,
  approvals: ApprovalIntent[],
  ranAt: string,
): ActionResult {
  // 1. Shape + param guard (also rejects forbidden/imperative param keys).
  const validation = validateActionRequest(request);
  if (!validation.valid) {
    return makeResult(
      request,
      "rejected",
      `invalid action request — ${validation.errors.join("; ")}`,
      ranAt,
    );
  }
  const req = validation.request;

  // 2. Allowlist gate — an unknown action never reaches a handler.
  if (!isAllowedAction(req.action)) {
    return makeResult(
      req,
      "rejected",
      `unknown action "${req.action}" — not in the allowlist registry`,
      ranAt,
    );
  }

  // 3. Approval gate — execution requires a matching, approved ApprovalIntent.
  const approval = approvals.find((a) => a.id === req.approval_id);
  if (!approval) {
    return makeResult(
      req,
      "rejected",
      `no approval "${req.approval_id}" in the ledger — execution requires an approved ApprovalIntent`,
      ranAt,
    );
  }
  if (approval.status !== "approved") {
    return makeResult(
      req,
      "rejected",
      `approval "${req.approval_id}" is ${approval.status}, not approved — execution blocked`,
      ranAt,
    );
  }
  if (approval.requested_action !== req.action) {
    return makeResult(
      req,
      "rejected",
      `approval/action mismatch — approval authorises "${approval.requested_action}", request asks for "${req.action}"`,
      ranAt,
    );
  }

  // 4. Run the pure demo handler.
  const outcome = runDemoHandler(req);
  return makeResult(req, outcome.ok ? "completed" : "rejected", outcome.detail, ranAt);
}

// ── Reading the action-results log ──────────────────────────────────────────

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Parse the JSONL action-results log (`.pulseos/action-results.jsonl`).
 * Read-only and lenient — a line that does not parse, or that lacks the
 * required `ActionResult` fields, is skipped (the dashboard never executes a
 * log line; it only displays well-formed results). Pure.
 */
export function parseActionResults(text: string): ActionResult[] {
  const results: ActionResult[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!isPlainObject(parsed)) continue;
    const { id, request_id, approval_id, action, status, detail, ran_at } = parsed;
    if (
      typeof id === "string" &&
      typeof request_id === "string" &&
      typeof approval_id === "string" &&
      typeof action === "string" &&
      typeof status === "string" &&
      ACTION_STATUS_SET.has(status) &&
      typeof detail === "string" &&
      typeof ran_at === "string"
    ) {
      results.push({
        id,
        request_id,
        approval_id,
        action,
        status: status as ActionStatus,
        detail,
        ran_at,
      });
    }
  }
  return results;
}
