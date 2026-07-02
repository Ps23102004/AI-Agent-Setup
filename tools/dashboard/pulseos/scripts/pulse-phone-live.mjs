/**
 * pulse-phone-live — PulseOS Phase 26: the gated live outbound-notification CLI.
 *
 * Phase 17's `pulse-phone` is dry-run BY CONSTRUCTION. Phase 26 adds the
 * **gated live path**: a stricter OpenClaw/iMessage readiness proof, and a send
 * that can transmit a real checkpoint notification — but ONLY when every one of
 * the 9 readiness gates is met. One unmet or unknown gate ⇒ dry-run.
 *
 * It is OUTBOUND-ONLY:
 *   - `probe` does a READ-ONLY check of the local OpenClaw install (CLI
 *     version, config presence, a loopback gateway probe) plus the operator's
 *     human-verified readiness assertions. It sends nothing.
 *   - `send` renders ONE live-eligible checkpoint event and either transmits it
 *     (all gates met + `--live`) or records a dry-run preview.
 *   - There is NO inbound path — no reply reader, no `openclaw message read`,
 *     no command grammar, no listener. The forbidden-key guard rejects every
 *     inbound shape and every raw-phone-number key.
 *   - A live send goes only to a recipient on the PulseOS allowlist
 *     (`.pulseos/phone-recipients.json`); the record stores the LABEL, never a
 *     number. The transmission is a fixed `execFile` argv — no shell.
 *
 * The logic here MIRRORS lib/pulse/phone-live.ts; template rendering is reused
 * from pulse-notify.mjs. The parity test (pulse-phone-live.test.ts) fails CI on
 * drift.
 *
 * Usage:
 *   node scripts/pulse-phone-live.mjs probe
 *   node scripts/pulse-phone-live.mjs send --event task-completed --task t [--detail "..."] [--live]
 *   node scripts/pulse-phone-live.mjs list
 */

import { execFile, execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

import { renderTemplate } from "./pulse-notify.mjs";

const execFileAsync = promisify(execFile);
const HERE = dirname(fileURLToPath(import.meta.url));

export const PHONE_LIVE_DIR = resolve(HERE, "..", ".pulseos");
export const PHONE_LIVE_LOG_PATH = join(PHONE_LIVE_DIR, "phone-live-sends.jsonl");
const OPENCLAW_CONFIG_PATH = join(homedir(), ".openclaw", "openclaw.json");
const READINESS_FILE = join(PHONE_LIVE_DIR, "phone-live-readiness.json");
const RECIPIENTS_FILE = join(PHONE_LIVE_DIR, "phone-recipients.json");
const GRANT_LEDGER_PATH = join(PHONE_LIVE_DIR, "approval-grants.jsonl");
const GATEWAY_URL = "http://127.0.0.1:18789";

/** Mirrors LIVE_OUTBOUND_EVENTS in lib/pulse/phone-live.ts. */
export const LIVE_OUTBOUND_EVENTS = ["task-completed", "approval-needed"];
/** Mirrors LIVE_SEND_STATUSES / LIVE_SEND_MODES. */
export const LIVE_SEND_STATUSES = ["delivered", "failed", "dry-run", "blocked"];
export const LIVE_SEND_MODES = ["live", "dry-run"];

/** Mirrors PHONE_LIVE_KEYS in lib/pulse/phone-live.ts. */
export const PHONE_LIVE_KEYS = [
  "id",
  "taskId",
  "event",
  "recipientLabel",
  "title",
  "body",
  "priority",
  "mode",
  "delivered",
  "status",
  "gatesMet",
  "gatesTotal",
  "note",
  "ranAt",
];

/** Mirrors FORBIDDEN_PHONE_LIVE_KEYS in lib/pulse/phone-live.ts. */
export const FORBIDDEN_PHONE_LIVE_KEYS = [
  "reply",
  "replies",
  "inbound",
  "incoming",
  "received",
  "message_in",
  "command",
  "cmd",
  "exec",
  "execute",
  "run",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "callback",
  "webhook",
  "listener",
  "handler",
  "approve",
  "authorize",
  "grant",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
  "target",
  "number",
  "phone",
  "msisdn",
];

const LIVE_OUTBOUND_EVENT_SET = new Set(LIVE_OUTBOUND_EVENTS);
const PHONE_LIVE_KEY_SET = new Set(PHONE_LIVE_KEYS);
const FORBIDDEN_PHONE_LIVE_KEY_SET = new Set(FORBIDDEN_PHONE_LIVE_KEYS);
const LIVE_SEND_STATUS_SET = new Set(LIVE_SEND_STATUSES);
const LIVE_SEND_MODE_SET = new Set(LIVE_SEND_MODES);

/** MIRRORS isLiveOutboundEvent. */
export function isLiveOutboundEvent(event) {
  return LIVE_OUTBOUND_EVENT_SET.has(event);
}

/** MIRRORS evaluatePhoneLiveReadiness. */
export function evaluatePhoneLiveReadiness(probe) {
  const gates = [
    {
      id: "cli-present",
      label: "Hermes (OpenClaw) CLI present",
      met: probe.cliPresent,
      note: probe.cliPresent ? "the `openclaw` CLI is on PATH" : "the `openclaw` CLI was not found",
    },
    {
      id: "config-present",
      label: "Hermes (OpenClaw) config present",
      met: probe.configPresent,
      note: probe.configPresent
        ? "~/.openclaw/openclaw.json exists"
        : "~/.openclaw/openclaw.json is missing",
    },
    {
      id: "canonical-build",
      label: "Canonical Hermes (OpenClaw) build confirmed",
      met: probe.canonicalBuild,
      note: probe.canonicalBuild
        ? "the canonical OpenClaw build is confirmed"
        : `the build${probe.version ? ` (${probe.version})` : ""} is not confirmed canonical — the stale global build is not trusted for live send`,
    },
    {
      id: "gateway-reachable",
      label: "Gateway reachable on loopback",
      met: probe.gatewayReachable,
      note: probe.gatewayReachable
        ? "the gateway answered a read-only loopback probe"
        : "the gateway did not answer a read-only loopback probe",
    },
    {
      id: "full-disk-access",
      label: "Messages.app Full Disk Access confirmed",
      met: probe.fullDiskAccess,
      note: probe.fullDiskAccess
        ? "Messages.app Full Disk Access is confirmed"
        : "Full Disk Access is unconfirmed — the iMessage provider is not trusted (07-phone-reporting.md)",
    },
    {
      id: "imessage-healthy",
      label: "iMessage channel verified healthy",
      met: probe.imessageHealthy,
      note: probe.imessageHealthy
        ? "the iMessage channel is verified healthy"
        : "the iMessage channel is unverified",
    },
    {
      id: "recipient-allowlisted",
      label: "Recipient on the PulseOS allowlist",
      met: probe.recipientAllowlisted,
      note: probe.recipientAllowlisted
        ? "a verified recipient is on the allowlist"
        : "no recipient is on the PulseOS allowlist — a live send has no permitted target",
    },
    {
      id: "approval-grant",
      label: "Active approval grant for a live phone send",
      met: probe.approvalGrantActive,
      note: probe.approvalGrantActive
        ? "an active ApprovalGrant authorises a live phone send"
        : "no active approval grant authorises a live phone send",
    },
    {
      id: "operator-live-flag",
      label: "Operator --live flag",
      met: probe.operatorLiveFlag,
      note: probe.operatorLiveFlag
        ? "the operator passed the explicit --live flag"
        : "the operator did not pass --live — dry-run by default",
    },
  ];
  const unmetCount = gates.filter((g) => !g.met).length;
  const allGatesMet = unmetCount === 0;
  return {
    gates,
    unmetCount,
    allGatesMet,
    mode: allGatesMet ? "live" : "dry-run",
    realSendAvailable: allGatesMet,
    summary: allGatesMet
      ? "All 9 readiness gates met — a single live outbound notification is permitted."
      : `${unmetCount} of ${gates.length} readiness gates unmet — outbound phone send stays DRY-RUN.`,
  };
}

/** MIRRORS dispatchLiveSend. */
export function dispatchLiveSend(id, event, ctx, recipientLabel, readiness, ranAt, outcome) {
  const gatesMet = readiness.gates.filter((g) => g.met).length;
  const gatesTotal = readiness.gates.length;

  if (!isLiveOutboundEvent(event)) {
    return {
      id,
      taskId: ctx.taskId,
      event: "task-completed",
      recipientLabel,
      title: "(blocked)",
      body: `event "${event}" is not one of the live-eligible outbound classes`,
      priority: "normal",
      mode: "dry-run",
      delivered: false,
      status: "blocked",
      gatesMet,
      gatesTotal,
      note: `blocked — "${event}" is not in the live outbound allowlist (${LIVE_OUTBOUND_EVENTS.join(", ")})`,
      ranAt,
    };
  }

  const rendered = renderTemplate(event, ctx);

  if (!readiness.allGatesMet || outcome === null) {
    return {
      id,
      taskId: ctx.taskId,
      event,
      recipientLabel,
      title: rendered.title,
      body: rendered.body,
      priority: rendered.priority,
      mode: "dry-run",
      delivered: false,
      status: "dry-run",
      gatesMet,
      gatesTotal,
      note: `dry-run — ${readiness.summary} The message was rendered; nothing was transmitted.`,
      ranAt,
    };
  }

  return {
    id,
    taskId: ctx.taskId,
    event,
    recipientLabel,
    title: rendered.title,
    body: rendered.body,
    priority: rendered.priority,
    mode: "live",
    delivered: outcome.delivered,
    status: outcome.status,
    gatesMet,
    gatesTotal,
    note: outcome.note,
    ranAt,
  };
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS validatePhoneLiveSendRecord. */
export function validatePhoneLiveSendRecord(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["phone live-send record is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_PHONE_LIVE_KEY_SET.has(lower)) {
      errors.push(`${key}: inbound/imperative/secret/phone-number key forbidden`);
    } else if (!PHONE_LIVE_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.event !== "string" || !LIVE_OUTBOUND_EVENT_SET.has(raw.event))
    errors.push("event: not a live-eligible outbound class");
  if (typeof raw.recipientLabel !== "string" || raw.recipientLabel.length === 0)
    errors.push("recipientLabel: missing");
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing");
  if (typeof raw.body !== "string" || raw.body.length === 0) errors.push("body: missing");
  if (raw.priority !== "attention" && raw.priority !== "normal")
    errors.push("priority: not attention/normal");
  if (typeof raw.mode !== "string" || !LIVE_SEND_MODE_SET.has(raw.mode))
    errors.push("mode: not live/dry-run");
  if (typeof raw.delivered !== "boolean") errors.push("delivered: must be a boolean");
  if (typeof raw.status !== "string" || !LIVE_SEND_STATUS_SET.has(raw.status))
    errors.push("status: not delivered/failed/dry-run/blocked");
  if (typeof raw.gatesMet !== "number" || raw.gatesMet < 0)
    errors.push("gatesMet: not a non-negative number");
  if (typeof raw.gatesTotal !== "number" || raw.gatesTotal <= 0)
    errors.push("gatesTotal: not a positive number");
  if (typeof raw.note !== "string") errors.push("note: missing");
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt)))
    errors.push("ranAt: not an ISO-8601 timestamp");

  if (raw.mode === "dry-run" && raw.delivered === true)
    errors.push("delivered: a dry-run record must have delivered=false");
  if (raw.status === "dry-run" && raw.mode !== "dry-run")
    errors.push("status: a 'dry-run' status requires mode 'dry-run'");
  if (raw.delivered === true && raw.mode !== "live")
    errors.push("delivered: delivered=true requires mode 'live'");
  if (raw.status === "delivered" && raw.delivered !== true)
    errors.push("status: a 'delivered' status requires delivered=true");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, record: raw };
}

/** MIRRORS parsePhoneLiveSendLog. */
export function parsePhoneLiveSendLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validatePhoneLiveSendRecord(parsed);
    if (v.valid) out.push(v.record);
  }
  return out;
}

/** MIRRORS summarizePhoneLiveSends. */
export function summarizePhoneLiveSends(records) {
  return {
    total: records.length,
    delivered: records.filter((r) => r.status === "delivered").length,
    failed: records.filter((r) => r.status === "failed").length,
    dryRun: records.filter((r) => r.status === "dry-run").length,
    blocked: records.filter((r) => r.status === "blocked").length,
  };
}

/** Append one live-send record to the log. Path-bounded to `.pulseos/`. */
export function appendPhoneLiveSend(record, logPath = PHONE_LIVE_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(PHONE_LIVE_LOG_PATH) && !target.startsWith(resolve(PHONE_LIVE_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(record)}\n`, "utf8");
  return record;
}

// ── The real readiness probe (read-only) ────────────────────────────────────

/** Read the operator's human-verified readiness assertions, if present. */
function readOperatorReadiness() {
  const fallback = { canonicalBuild: false, fullDiskAccess: false, imessageHealthy: false };
  if (!existsSync(READINESS_FILE)) return fallback;
  try {
    const j = JSON.parse(readFileSync(READINESS_FILE, "utf8"));
    return {
      canonicalBuild: j.canonicalBuild === true,
      fullDiskAccess: j.fullDiskAccess === true,
      imessageHealthy: j.imessageHealthy === true,
    };
  } catch {
    return fallback;
  }
}

/** Read the PulseOS recipient allowlist `[{ label, target }]`, if present. */
function readRecipientAllowlist() {
  if (!existsSync(RECIPIENTS_FILE)) return [];
  try {
    const j = JSON.parse(readFileSync(RECIPIENTS_FILE, "utf8"));
    return Array.isArray(j)
      ? j.filter(
          (r) =>
            r &&
            typeof r.label === "string" &&
            r.label.length > 0 &&
            typeof r.target === "string" &&
            r.target.length > 0,
        )
      : [];
  } catch {
    return [];
  }
}

/**
 * Whether the Phase 18 grant ledger holds a grant that specifically authorises
 * a Phase 26 live phone send. The match is deliberately STRICT — a generic
 * "notification" grant does not count; the grant must name `phone-live`, so the
 * gate is honestly unmet until the operator records a Phase-26-scoped grant.
 */
function hasPhoneApprovalGrant() {
  if (!existsSync(GRANT_LEDGER_PATH)) return false;
  try {
    for (const line of readFileSync(GRANT_LEDGER_PATH, "utf8").split(/\r?\n/)) {
      if (line.trim().length === 0) continue;
      if (/phone-live/i.test(line)) return true;
    }
  } catch {
    /* unreadable — treat as no grant */
  }
  return false;
}

/** One read-only loopback probe of the OpenClaw gateway. */
async function probeGateway() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(GATEWAY_URL, { signal: controller.signal });
    return res.ok || res.status === 200;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/** Run the full read-only readiness probe. Spawns only `openclaw --version`. */
async function runProbe(operatorLiveFlag) {
  let cliPresent = false;
  let version = "";
  try {
    version = String(execFileSync("openclaw", ["--version"], { timeout: 6000 }))
      .trim()
      .split(/\r?\n/)
      .pop()
      .trim();
    cliPresent = true;
  } catch {
    cliPresent = false;
  }
  const operator = readOperatorReadiness();
  const recipients = readRecipientAllowlist();
  return {
    cliPresent,
    configPresent: existsSync(OPENCLAW_CONFIG_PATH),
    version,
    canonicalBuild: operator.canonicalBuild,
    gatewayReachable: await probeGateway(),
    fullDiskAccess: operator.fullDiskAccess,
    imessageHealthy: operator.imessageHealthy,
    recipientAllowlisted: recipients.length > 0,
    approvalGrantActive: hasPhoneApprovalGrant(),
    operatorLiveFlag,
  };
}

// ── The real (gated) OpenClaw send ──────────────────────────────────────────

/**
 * Transmit ONE outbound message via the OpenClaw CLI — a fixed `execFile` argv,
 * no shell. This is reached ONLY when every readiness gate is met. It returns
 * an honest `{ delivered, status, note }` outcome and never throws.
 */
async function attemptOpenClawSend(target, text) {
  try {
    await execFileAsync("openclaw", ["message", "send", "--target", target, "--message", text], {
      timeout: 20_000,
    });
    return { delivered: true, status: "delivered", note: "OpenClaw reported the message was sent" };
  } catch (err) {
    const msg = err && err.message ? String(err.message).split(/\r?\n/)[0] : String(err);
    return { delivered: false, status: "failed", note: `live send failed — ${msg}` };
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

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-phone-live — PulseOS Phase 26 gated live outbound-notification CLI",
        "",
        "  probe                            run the read-only readiness probe + gate matrix",
        "  send --event <e> --task <id> [--detail <t>] [--live]",
        "  list                             print recorded live-send attempts",
        "",
        `live-eligible events: ${LIVE_OUTBOUND_EVENTS.join(" | ")}`,
        "Outbound-only. Dry-run unless ALL 9 readiness gates pass. No inbound path.",
        "A live send needs --live + every gate met; otherwise it is a dry-run preview.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "probe") {
    const readiness = evaluatePhoneLiveReadiness(await runProbe(false));
    console.log("── OpenClaw / iMessage live-send readiness ───────────────────");
    for (const g of readiness.gates) {
      console.log(`  [${g.met ? "OK " : "-- "}] ${g.label}`);
      console.log(`         ${g.note}`);
    }
    console.log("");
    console.log(readiness.summary);
    console.log(`mode: ${readiness.mode.toUpperCase()}`);
    process.exit(0);
  }

  if (cmd === "send") {
    const event = flags.event;
    const taskId = flags.task;
    const detail = flags.detail && flags.detail !== "true" ? flags.detail : "";
    const live = flags.live === "true" || flags.live === true;

    if (!event || event === "true") {
      console.error(`send needs --event <${LIVE_OUTBOUND_EVENTS.join("|")}>`);
      process.exit(2);
    }
    if (!taskId || taskId === "true") {
      console.error("send needs --task <task-id>");
      process.exit(2);
    }

    const probe = await runProbe(live);
    const readiness = evaluatePhoneLiveReadiness(probe);
    const recipients = readRecipientAllowlist();
    const recipientLabel = recipients.length > 0 ? recipients[0].label : "(none — allowlist empty)";
    const ranAt = new Date().toISOString();
    const id = `phl:${event}:${Date.now()}`;
    const ctx = { taskId, detail };

    console.log(`── live-send · ${event} ──────────────────────────────────────`);
    console.log(readiness.summary);

    let outcome = null;
    if (readiness.allGatesMet && isLiveOutboundEvent(event)) {
      // Every gate met — attempt the ONE real outbound send.
      console.log(`all gates met — transmitting one live notification to "${recipientLabel}"…`);
      const rendered = renderTemplate(event, ctx);
      outcome = await attemptOpenClawSend(recipients[0].target, `${rendered.title} — ${rendered.body}`);
    } else {
      console.log("staying DRY-RUN — the message will be rendered, not transmitted.");
    }

    const record = dispatchLiveSend(id, event, ctx, recipientLabel, readiness, ranAt, outcome);
    const v = validatePhoneLiveSendRecord(record);
    if (!v.valid) {
      console.error("internal error — built an invalid live-send record:");
      for (const e of v.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    try {
      appendPhoneLiveSend(v.record);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
    console.log("");
    console.log(`[${v.record.status}/${v.record.mode}] ${id} · ${v.record.gatesMet}/${v.record.gatesTotal} gates`);
    console.log(`  title: ${v.record.title}`);
    console.log(`  ${v.record.note}`);
    console.log(`recorded -> ${PHONE_LIVE_LOG_PATH}`);
    process.exit(v.record.status === "failed" ? 1 : 0);
  }

  if (cmd === "list") {
    if (!existsSync(PHONE_LIVE_LOG_PATH)) {
      console.log("phone live-send log is empty");
      process.exit(0);
    }
    const records = parsePhoneLiveSendLog(readFileSync(PHONE_LIVE_LOG_PATH, "utf8"));
    if (records.length === 0) {
      console.log("phone live-send log has no valid records");
      process.exit(0);
    }
    const s = summarizePhoneLiveSends(records);
    for (const r of records) {
      console.log(`  [${r.status}/${r.mode}] ${r.id} · ${r.event} · ${r.gatesMet}/${r.gatesTotal} gates`);
      console.log(`      ${r.title} — ${r.note}`);
    }
    console.log("");
    console.log(
      `${s.total} attempt(s) · ${s.delivered} delivered · ${s.failed} failed · ` +
        `${s.dryRun} dry-run · ${s.blocked} blocked`,
    );
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: probe | send | list)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}
