/**
 * pulse-approval-grant — PulseOS Phase 18: the approval-bridge CLI.
 *
 * Records an `ApprovalGrant` — a hardened, scoped, expiring, hash-chained
 * governance record that bridges an `ApprovalIntent` to the metadata an audit
 * needs. Operator-invoked only.
 *
 * It NEVER:
 *   - executes or releases anything — a grant records authority, never
 *     exercises it; the action gateway (`runAction`) does not read grants;
 *   - runs a shell command, spawns a process, or calls the network;
 *   - writes any file outside `.pulseos/`.
 *
 * Each grant is chained: its `prevHash` is the previous grant's `contentHash`.
 * `verify` recomputes the chain — editing any past grant is detected.
 *
 * The bridge logic here MIRRORS lib/pulse/approval-bridge.ts; the parity test
 * (pulse-approval-grant.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-approval-grant.mjs grant --approval appr:1 --task t \
 *        --action emit_event --target "the event log" [--scope single-action] \
 *        [--risk low] [--operator parth] [--ttl 3600]
 *   node scripts/pulse-approval-grant.mjs verify
 *   node scripts/pulse-approval-grant.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const GRANT_DIR = resolve(HERE, "..", ".pulseos");
export const GRANT_LOG_PATH = join(GRANT_DIR, "approval-grants.jsonl");

/** Mirrors lib/pulse/approval-bridge.ts. */
export const GRANT_SCOPES = ["single-action", "task", "session"];
export const GENESIS_HASH = "genesis";
export const APPROVAL_RISKS = ["low", "medium", "high", "critical"];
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
];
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
];

const FORBIDDEN_GRANT_KEY_SET = new Set(FORBIDDEN_GRANT_KEYS);
const GRANT_KEY_SET = new Set(GRANT_KEYS);
const GRANT_SCOPE_SET = new Set(GRANT_SCOPES);
const APPROVAL_RISK_SET = new Set(APPROVAL_RISKS);

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS cyrb53. */
function cyrb53(str, seed) {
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

/** MIRRORS canonicalGrantString. */
export function canonicalGrantString(g) {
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

/** MIRRORS hashGrant. */
export function hashGrant(g) {
  const s = canonicalGrantString(g);
  const a = cyrb53(s, 0).toString(16).padStart(14, "0");
  const b = cyrb53(s, 0x9e3779b9).toString(16).padStart(14, "0");
  return `${a}${b}`;
}

/** MIRRORS buildGrant. */
export function buildGrant(input, prevHash) {
  const withoutHash = { ...input, prevHash };
  return { ...withoutHash, contentHash: hashGrant(withoutHash) };
}

/** MIRRORS validateApprovalGrant. */
export function validateApprovalGrant(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["approval grant is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_GRANT_KEY_SET.has(lower)) errors.push(`${key}: imperative/authority key forbidden`);
    else if (!GRANT_KEY_SET.has(key)) errors.push(`${key}: unknown key`);
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.approvalId !== "string" || raw.approvalId.length === 0)
    errors.push("approvalId: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.requestedAction !== "string" || raw.requestedAction.length === 0)
    errors.push("requestedAction: missing");
  if (typeof raw.target !== "string" || raw.target.length === 0) errors.push("target: missing");
  if (typeof raw.scope !== "string" || !GRANT_SCOPE_SET.has(raw.scope)) errors.push("scope: invalid");
  if (typeof raw.risk !== "string" || !APPROVAL_RISK_SET.has(raw.risk)) errors.push("risk: invalid");
  if (typeof raw.operator !== "string" || raw.operator.length === 0)
    errors.push("operator: missing — an identity is required");
  const grantedOk = typeof raw.grantedAt === "string" && !Number.isNaN(Date.parse(raw.grantedAt));
  const expiresOk = typeof raw.expiresAt === "string" && !Number.isNaN(Date.parse(raw.expiresAt));
  if (!grantedOk) errors.push("grantedAt: not an ISO-8601 timestamp");
  if (!expiresOk) errors.push("expiresAt: not an ISO-8601 timestamp");
  if (grantedOk && expiresOk && Date.parse(raw.expiresAt) <= Date.parse(raw.grantedAt))
    errors.push("expiresAt: must be after grantedAt");
  if (typeof raw.prevHash !== "string" || raw.prevHash.length === 0) errors.push("prevHash: missing");
  if (typeof raw.contentHash !== "string" || raw.contentHash.length === 0)
    errors.push("contentHash: missing");

  if (errors.length === 0) {
    const recomputed = hashGrant(raw);
    if (recomputed !== raw.contentHash) {
      errors.push(`contentHash mismatch — the grant was tampered with`);
    }
  }

  return errors.length > 0 ? { valid: false, errors } : { valid: true, grant: raw };
}

/** MIRRORS parseGrantLedger. */
export function parseGrantLedger(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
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

/** MIRRORS verifyGrantChain. */
export function verifyGrantChain(grants) {
  for (let i = 0; i < grants.length; i++) {
    const g = grants[i];
    if (hashGrant(g) !== g.contentHash) {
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
    detail: grants.length === 0 ? "no grants — empty ledger" : `${grants.length} grant(s) — hash chain intact`,
  };
}

/** MIRRORS grantStatus. */
export function grantStatus(grant, nowIso) {
  return Date.parse(nowIso) < Date.parse(grant.expiresAt) ? "active" : "expired";
}

/** Append one grant. Path-bounded to `.pulseos/`. */
export function appendGrant(grant, logPath = GRANT_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(GRANT_LOG_PATH) && !target.startsWith(resolve(GRANT_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(grant)}\n`, "utf8");
  return grant;
}

/** Read the current grant ledger (valid grants only). */
function readGrants() {
  if (!existsSync(GRANT_LOG_PATH)) return [];
  return parseGrantLedger(readFileSync(GRANT_LOG_PATH, "utf8"));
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

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-approval-grant — PulseOS Phase 18 approval-bridge CLI",
        "",
        "  grant --approval <id> --task <id> --action <name> --target <label>",
        "        [--scope single-action|task|session] [--risk low|medium|high|critical]",
        "        [--operator <name>] [--ttl <seconds>]",
        "  verify                          recompute + verify the grant hash chain",
        "  list                            print recorded grants",
        "",
        "A grant records authority — it never executes or releases anything.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "grant") {
    const approvalId = flags.approval;
    const taskId = flags.task;
    const action = flags.action;
    const target = flags.target;
    const scope = flags.scope && flags.scope !== "true" ? flags.scope : "single-action";
    const risk = flags.risk && flags.risk !== "true" ? flags.risk : "low";
    const operator = flags.operator && flags.operator !== "true" ? flags.operator : "parth";
    const ttl = flags.ttl && flags.ttl !== "true" ? Number(flags.ttl) : 3600;

    const missing = [];
    if (!approvalId || approvalId === "true") missing.push("--approval");
    if (!taskId || taskId === "true") missing.push("--task");
    if (!action || action === "true") missing.push("--action");
    if (!target || target === "true") missing.push("--target");
    if (missing.length > 0) {
      console.error(`grant needs: ${missing.join(", ")}`);
      process.exit(2);
    }
    if (!GRANT_SCOPE_SET.has(scope)) {
      console.error(`--scope must be one of: ${GRANT_SCOPES.join(", ")}`);
      process.exit(2);
    }
    if (!APPROVAL_RISK_SET.has(risk)) {
      console.error(`--risk must be one of: ${APPROVAL_RISKS.join(", ")}`);
      process.exit(2);
    }
    if (!Number.isFinite(ttl) || ttl <= 0) {
      console.error("--ttl must be a positive number of seconds");
      process.exit(2);
    }

    const existing = readGrants();
    const chain = verifyGrantChain(existing);
    if (!chain.intact) {
      console.error(`refusing to append — ${chain.detail}`);
      process.exit(1);
    }
    const prevHash = existing.length === 0 ? GENESIS_HASH : existing[existing.length - 1].contentHash;
    const grantedAt = new Date();
    const grant = buildGrant(
      {
        id: `grant:${grantedAt.getTime()}`,
        approvalId,
        taskId,
        requestedAction: action,
        target,
        scope,
        risk,
        operator,
        grantedAt: grantedAt.toISOString(),
        expiresAt: new Date(grantedAt.getTime() + ttl * 1000).toISOString(),
      },
      prevHash,
    );
    const validation = validateApprovalGrant(grant);
    if (!validation.valid) {
      console.error("internal error — built an invalid grant:");
      for (const e of validation.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    appendGrant(validation.grant);
    console.log(`recorded grant ${grant.id} (${scope}, ${risk}, ttl ${ttl}s)`);
    console.log(`  action: ${action} · target: ${target}`);
    console.log(`  contentHash: ${grant.contentHash}`);
    console.log(`  -> ${GRANT_LOG_PATH}`);
    console.log("a grant records authority — it executes nothing.");
    process.exit(0);
  }

  if (cmd === "verify") {
    const grants = readGrants();
    const v = verifyGrantChain(grants);
    console.log(`── grant chain verification ──────────────────────────────────`);
    console.log(`  ${v.detail}`);
    console.log(`  intact: ${v.intact}${v.brokenAt !== null ? ` · broken at index ${v.brokenAt}` : ""}`);
    process.exit(v.intact ? 0 : 1);
  }

  if (cmd === "list") {
    const grants = readGrants();
    if (grants.length === 0) {
      console.log("grant ledger is empty");
      process.exit(0);
    }
    const now = new Date().toISOString();
    for (const g of grants) {
      console.log(`  [${grantStatus(g, now)}] ${g.id} · ${g.requestedAction} · ${g.scope} · ${g.risk}`);
      console.log(`      target: ${g.target} · operator: ${g.operator} · expires ${g.expiresAt}`);
    }
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: grant | verify | list)`);
  process.exit(2);
}
