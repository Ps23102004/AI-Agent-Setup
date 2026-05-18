/**
 * pulse-approval — PulseOS Phase 10: the approval-capture CLI.
 *
 * Captures an approval **intent** into a local, append-only, git-ignored
 * ledger — `.pulseos/approval-ledger.jsonl`. It records that a human was asked
 * to approve something, and the decision. It is capture, NOT release:
 *
 *   - It NEVER executes anything. An approval records intent; it does not act.
 *   - It writes ONLY `.pulseos/approval-ledger.jsonl`, append-only.
 *   - It runs no subprocess, opens no network connection, touches no other
 *     file, and has no inbound channel (no phone reply, no remote control).
 *
 * Invoked MANUALLY by the operator. The validation here MIRRORS
 * lib/pulse/approvals.ts; the parity test (pulse-approval.test.ts) fails CI on
 * drift.
 *
 * Usage:
 *   node scripts/pulse-approval.mjs create --task <id> --action <name> \
 *        --summary <text> [--risk low|medium|high|critical] [--id <id>]
 *   node scripts/pulse-approval.mjs decide --id <id> --status approved|rejected --by <name>
 *   node scripts/pulse-approval.mjs expire --id <id>
 *   node scripts/pulse-approval.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Hardcoded destination — local, git-ignored, append-only. */
export const LEDGER_DIR = resolve(HERE, "..", ".pulseos");
export const LEDGER_PATH = join(LEDGER_DIR, "approval-ledger.jsonl");

/** Vocabulary — mirrors lib/pulse/approvals.ts. */
export const APPROVAL_STATUSES = ["pending", "approved", "rejected", "expired"];
export const APPROVAL_RISKS = ["low", "medium", "high", "critical"];
export const APPROVAL_SUMMARY_MAX = 240;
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
];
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
];

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate a raw value as an ApprovalIntent. MIRRORS `validateApprovalIntent`
 * in lib/pulse/approvals.ts. Returns every problem found.
 */
export function validateApprovalIntent(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["approval is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_APPROVAL_KEYS.includes(lower)) {
      errors.push(`${key}: imperative/authority/secret key forbidden — an approval records a request, never a command`);
    } else if (!APPROVAL_KEYS.includes(key)) {
      errors.push(`${key}: unknown key — only the 9 ApprovalIntent fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.task_id !== "string" || raw.task_id.length === 0) errors.push("task_id: missing");
  if (typeof raw.requested_action !== "string" || raw.requested_action.length === 0)
    errors.push("requested_action: missing");
  if (typeof raw.summary !== "string" || raw.summary.length === 0) errors.push("summary: missing");
  else if (raw.summary.length > APPROVAL_SUMMARY_MAX) errors.push("summary: too long");
  if (typeof raw.risk !== "string" || !APPROVAL_RISKS.includes(raw.risk)) errors.push("risk: invalid");
  if (typeof raw.status !== "string" || !APPROVAL_STATUSES.includes(raw.status))
    errors.push("status: invalid");
  if (typeof raw.created_at !== "string" || Number.isNaN(Date.parse(raw.created_at)))
    errors.push("created_at: not an ISO-8601 timestamp");
  if (raw.decided_at !== undefined && (typeof raw.decided_at !== "string" || Number.isNaN(Date.parse(raw.decided_at))))
    errors.push("decided_at: not an ISO-8601 timestamp");
  if (raw.decided_by !== undefined && (typeof raw.decided_by !== "string" || raw.decided_by.length === 0))
    errors.push("decided_by: not a non-empty string");

  if (raw.status === "pending") {
    if (raw.decided_at !== undefined) errors.push("pending: must not carry decided_at");
    if (raw.decided_by !== undefined) errors.push("pending: must not carry decided_by");
  } else if (raw.status === "approved" || raw.status === "rejected") {
    if (raw.decided_at === undefined) errors.push(`${raw.status}: requires decided_at`);
    if (raw.decided_by === undefined) errors.push(`${raw.status}: requires decided_by`);
  } else if (raw.status === "expired") {
    if (raw.decided_at === undefined) errors.push("expired: requires decided_at");
  }

  return errors.length > 0 ? { valid: false, errors } : { valid: true, intent: raw };
}

/** Parse a JSONL approval ledger. MIRRORS `parseApprovalLedger`. */
export function parseApprovalLedger(text) {
  const records = [];
  const invalid = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      invalid.push({ line: i + 1, raw, errors: [`not valid JSON: ${err.message}`] });
      continue;
    }
    const result = validateApprovalIntent(parsed);
    if (result.valid) records.push(result.intent);
    else invalid.push({ line: i + 1, raw, errors: result.errors });
  }
  return { records, invalid };
}

/** Fold an append-only ledger — latest record per id wins. MIRRORS `foldApprovalLedger`. */
export function foldApprovalLedger(records) {
  const latest = new Map();
  const order = [];
  for (const rec of records) {
    if (!latest.has(rec.id)) order.push(rec.id);
    latest.set(rec.id, rec);
  }
  return order.map((id) => latest.get(id));
}

/** Read + fold the current ledger. Read-only; missing/unreadable -> empty. */
function readLedger() {
  try {
    if (!existsSync(LEDGER_PATH)) return [];
    return foldApprovalLedger(parseApprovalLedger(readFileSync(LEDGER_PATH, "utf8")).records);
  } catch {
    return [];
  }
}

/**
 * Append one validated ApprovalIntent to the ledger. Throws on an invalid
 * record or a path outside `.pulseos/`. Append-only — never edits a line.
 */
export function appendApproval(intent, ledgerPath = LEDGER_PATH) {
  const target = resolve(ledgerPath);
  if (target !== resolve(LEDGER_PATH) && !target.startsWith(resolve(LEDGER_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  const result = validateApprovalIntent(intent);
  if (!result.valid) throw new Error(`invalid approval — ${result.errors.join("; ")}`);
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(result.intent)}\n`, "utf8");
  return result.intent;
}

// ── CLI ─────────────────────────────────────────────────────────────────────

/** Minimal `--flag value` parser. */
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

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-approval — PulseOS Phase 10 approval-capture CLI (local, append-only)",
        "",
        "  create  --task <id> --action <name> --summary <text> [--risk low|medium|high|critical] [--id <id>]",
        "  decide  --id <id> --status approved|rejected --by <name>",
        "  expire  --id <id>",
        "  list",
        "",
        "Captures approval intent only. It never executes anything.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "list") {
    const ledger = readLedger();
    if (ledger.length === 0) {
      console.log("approval ledger is empty");
    } else {
      for (const a of ledger) {
        const decided = a.decided_at ? ` · ${a.decided_at}${a.decided_by ? ` by ${a.decided_by}` : ""}` : "";
        console.log(`  [${a.status}] ${a.id} · ${a.requested_action} · risk=${a.risk}${decided}`);
        console.log(`      ${a.summary}`);
      }
    }
    process.exit(0);
  }

  if (cmd === "create") {
    const id = flags.id ?? `appr-${nowIso()}-${Math.random().toString(36).slice(2, 7)}`;
    const intent = {
      id,
      task_id: flags.task ?? "",
      requested_action: flags.action ?? "",
      summary: flags.summary ?? "",
      risk: flags.risk ?? "low",
      status: "pending",
      created_at: nowIso(),
    };
    try {
      appendApproval(intent);
    } catch (err) {
      fail(err.message);
    }
    console.log(`created pending approval ${id} -> ${LEDGER_PATH}`);
    process.exit(0);
  }

  if (cmd === "decide" || cmd === "expire") {
    const id = flags.id;
    if (!id || id === "true") fail("decide/expire requires --id <id>");
    const current = readLedger().find((a) => a.id === id);
    if (!current) fail(`no approval with id ${id} in the ledger`);
    if (current.status !== "pending") {
      fail(`approval ${id} is already ${current.status} — the ledger is append-only, not re-decidable`);
    }
    let next;
    if (cmd === "expire") {
      next = { ...current, status: "expired", decided_at: nowIso() };
    } else {
      const status = flags.status;
      if (status !== "approved" && status !== "rejected") {
        fail("decide requires --status approved|rejected");
      }
      const by = flags.by && flags.by !== "true" ? flags.by : null;
      if (!by) fail("decide requires --by <name>");
      next = { ...current, status, decided_at: nowIso(), decided_by: by };
    }
    try {
      appendApproval(next);
    } catch (err) {
      fail(err.message);
    }
    console.log(`approval ${id} -> ${next.status} -> ${LEDGER_PATH}`);
    process.exit(0);
  }

  fail(`unknown command: ${cmd} (try: create | decide | expire | list)`);
}
