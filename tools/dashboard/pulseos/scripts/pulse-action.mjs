/**
 * pulse-action — PulseOS Phase 12: the safe action execution prototype CLI.
 *
 * Runs ONE allowlisted no-op demo action through the gateway, and only when
 * it is authorised by an `approved` ApprovalIntent. It then appends the
 * `ActionResult` to `.pulseos/action-results.jsonl`.
 *
 * It NEVER:
 *   - runs a shell command, spawns a process, opens a PTY;
 *   - touches the network, git, OpenClaw, or any file outside `.pulseos/`;
 *   - runs an action absent from the allowlist registry;
 *   - runs anything without a matching approved ApprovalIntent.
 *
 * The three demo actions are pure no-ops — they produce a description and
 * nothing else. Invoked MANUALLY by the operator. The gateway logic MIRRORS
 * lib/pulse/action-gateway.ts + lib/pulse/actions.ts; the parity test
 * (pulse-action.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-action.mjs run --task <id> --approval <id> \
 *        --action emit_event|dry_run_notification_preview|record_mock_decision \
 *        [--params '<json>'] [--id <id>]
 *   node scripts/pulse-action.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { foldApprovalLedger, parseApprovalLedger } from "./pulse-approval.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

export const RESULTS_DIR = resolve(HERE, "..", ".pulseos");
export const RESULTS_PATH = join(RESULTS_DIR, "action-results.jsonl");
export const APPROVAL_LEDGER_PATH = join(RESULTS_DIR, "approval-ledger.jsonl");

/** Allowlist — mirrors ACTION_TYPES in lib/pulse/actions.ts. */
export const ACTION_TYPES = ["emit_event", "dry_run_notification_preview", "record_mock_decision"];

/** Mirrors ACTION_REQUEST_KEYS / FORBIDDEN_ACTION_PARAM_KEYS in actions.ts. */
export const ACTION_REQUEST_KEYS = ["id", "task_id", "approval_id", "action", "params", "requested_at"];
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
];

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Whether `name` is an allowlisted action. MIRRORS `isAllowedAction`. */
export function isAllowedAction(name) {
  return ACTION_TYPES.includes(name);
}

/** Validate an ActionRequest. MIRRORS `validateActionRequest` in actions.ts. */
export function validateActionRequest(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["action request is not an object"] };

  for (const key of Object.keys(raw)) {
    if (!ACTION_REQUEST_KEYS.includes(key)) {
      errors.push(`${key}: unknown key — only the 6 ActionRequest fields are allowed`);
    }
  }
  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.task_id !== "string" || raw.task_id.length === 0) errors.push("task_id: missing");
  if (typeof raw.approval_id !== "string" || raw.approval_id.length === 0)
    errors.push("approval_id: missing");
  if (typeof raw.action !== "string" || raw.action.length === 0) errors.push("action: missing");
  if (typeof raw.requested_at !== "string" || Number.isNaN(Date.parse(raw.requested_at)))
    errors.push("requested_at: not an ISO-8601 timestamp");

  if (!isPlainObject(raw.params)) {
    errors.push("params: missing or not an object");
  } else {
    for (const [key, value] of Object.entries(raw.params)) {
      if (FORBIDDEN_ACTION_PARAM_KEYS.includes(key.toLowerCase())) {
        errors.push(`params.${key}: imperative/authority/secret key forbidden — an action request describes intent, never a command`);
      }
      const t = typeof value;
      if (t !== "string" && t !== "number" && t !== "boolean") {
        errors.push(`params.${key}: must be a scalar (string/number/boolean)`);
      }
    }
  }
  return errors.length > 0 ? { valid: false, errors } : { valid: true, request: raw };
}

function makeResult(request, status, detail, ranAt) {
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

/** The 3 pure demo handlers. MIRRORS `runDemoHandler` in action-gateway.ts. */
function runDemoHandler(request) {
  switch (request.action) {
    case "emit_event": {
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
      return { ok: true, detail: `dry-run preview: [mock] ${title} — rendered; nothing was sent.` };
    }
    case "record_mock_decision": {
      const target = String(request.params.target_approval ?? "");
      if (target.length > 0 && target === request.approval_id) {
        return {
          ok: false,
          detail: `record_mock_decision may not decide its own authorising approval (${request.approval_id}) — self-authorisation is forbidden.`,
        };
      }
      const decision = String(request.params.decision ?? "noted");
      return {
        ok: true,
        detail: `mock decision recorded (demo): "${decision}"${target.length > 0 ? ` for ${target}` : ""} — the approval ledger was not written.`,
      };
    }
    default:
      return { ok: false, detail: `no handler for action "${request.action}"` };
  }
}

/** Run one action through the gateway. MIRRORS `runAction` in action-gateway.ts. */
export function runAction(request, approvals, ranAt) {
  const validation = validateActionRequest(request);
  if (!validation.valid) {
    return makeResult(request, "rejected", `invalid action request — ${validation.errors.join("; ")}`, ranAt);
  }
  const req = validation.request;

  if (!isAllowedAction(req.action)) {
    return makeResult(req, "rejected", `unknown action "${req.action}" — not in the allowlist registry`, ranAt);
  }

  const approval = approvals.find((a) => a.id === req.approval_id);
  if (!approval) {
    return makeResult(req, "rejected", `no approval "${req.approval_id}" in the ledger — execution requires an approved ApprovalIntent`, ranAt);
  }
  if (approval.status !== "approved") {
    return makeResult(req, "rejected", `approval "${req.approval_id}" is ${approval.status}, not approved — execution blocked`, ranAt);
  }
  if (approval.requested_action !== req.action) {
    return makeResult(req, "rejected", `approval/action mismatch — approval authorises "${approval.requested_action}", request asks for "${req.action}"`, ranAt);
  }

  const outcome = runDemoHandler(req);
  return makeResult(req, outcome.ok ? "completed" : "rejected", outcome.detail, ranAt);
}

/** Append one ActionResult to the results log. Path-bounded to `.pulseos/`. */
export function appendActionResult(result, resultsPath = RESULTS_PATH) {
  const target = resolve(resultsPath);
  if (target !== resolve(RESULTS_PATH) && !target.startsWith(resolve(RESULTS_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(result)}\n`, "utf8");
  return result;
}

/** Read + fold the approval ledger. Read-only; missing/unreadable -> empty. */
function readApprovals() {
  try {
    if (!existsSync(APPROVAL_LEDGER_PATH)) return [];
    return foldApprovalLedger(parseApprovalLedger(readFileSync(APPROVAL_LEDGER_PATH, "utf8")).records);
  } catch {
    return [];
  }
}

// ── CLI ─────────────────────────────────────────────────────────────────────

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].slice(2);
      const val = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[(i += 1)] : "true";
      flags[key] = val;
    }
  }
  return flags;
}

function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-action — PulseOS Phase 12 safe action prototype CLI",
        "",
        "  run   --task <id> --approval <id> --action <name> [--params '<json>'] [--id <id>]",
        "  list",
        "",
        `actions: ${ACTION_TYPES.join(" | ")}`,
        "Runs only allowlisted no-op demo actions, only behind an approved ApprovalIntent.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "list") {
    if (!existsSync(RESULTS_PATH)) {
      console.log("action-results log is empty");
      process.exit(0);
    }
    for (const line of readFileSync(RESULTS_PATH, "utf8").split(/\r?\n/)) {
      if (line.trim().length === 0) continue;
      try {
        const r = JSON.parse(line);
        console.log(`  [${r.status}] ${r.id} · ${r.action} · ${r.ran_at}`);
        console.log(`      ${r.detail}`);
      } catch {
        console.log(`  [malformed line] ${line}`);
      }
    }
    process.exit(0);
  }

  if (cmd === "run") {
    let params = {};
    if (flags.params && flags.params !== "true") {
      try {
        params = JSON.parse(flags.params);
      } catch (err) {
        console.error(`--params is not valid JSON: ${err.message}`);
        process.exit(2);
      }
    }
    const request = {
      id: flags.id && flags.id !== "true" ? flags.id : `act-${nowIso()}-${Math.random().toString(36).slice(2, 7)}`,
      task_id: flags.task ?? "",
      approval_id: flags.approval ?? "",
      action: flags.action ?? "",
      params,
      requested_at: nowIso(),
    };
    const result = runAction(request, readApprovals(), nowIso());
    try {
      appendActionResult(result);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
    console.log(`action ${result.action} -> ${result.status}`);
    console.log(`  ${result.detail}`);
    console.log(`  recorded ${result.id} -> ${RESULTS_PATH}`);
    process.exit(result.status === "completed" ? 0 : 1);
  }

  console.error(`unknown command: ${cmd} (try: run | list)`);
  process.exit(2);
}
