/**
 * pulse-phone — PulseOS Phase 17: the outbound phone-notification CLI.
 *
 * It dispatches an outbound workflow notification as a **dry-run preview** and
 * records a `PhoneSendRecord` audit entry. It is operator-invoked only.
 *
 * It is OUTBOUND-ONLY and dry-run by construction:
 *   - `probe` does a READ-ONLY filesystem check of the local OpenClaw install —
 *     it spawns nothing, opens no socket, sends nothing;
 *   - `send` renders an allowed event and records a dry-run `PhoneSendRecord` —
 *     `delivered` is always `false`; nothing is transmitted;
 *   - there is NO inbound path — no reply reader, no command grammar, no
 *     listener; a forbidden-key guard rejects any inbound shape.
 *
 * It NEVER: transmits a message, opens a network socket, runs a shell command,
 * spawns a process, reads an inbound message, or writes outside `.pulseos/`.
 *
 * The dispatch logic here MIRRORS lib/pulse/phone-dispatch.ts; template
 * rendering is reused from pulse-notify.mjs (itself a tested mirror of
 * transport.ts). The parity test (pulse-phone.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-phone.mjs probe
 *   node scripts/pulse-phone.mjs send --event tests-passed --task t --detail "..." [--approval id]
 *   node scripts/pulse-phone.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { renderTemplate } from "./pulse-notify.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

export const PHONE_DIR = resolve(HERE, "..", ".pulseos");
export const PHONE_LOG_PATH = join(PHONE_DIR, "phone-sends.jsonl");

/** Mirrors OUTBOUND_EVENTS in lib/pulse/phone-dispatch.ts. */
export const OUTBOUND_EVENTS = [
  "task-started",
  "tests-passed",
  "tests-failed",
  "approval-needed",
  "task-completed",
];

/** Mirrors SEND_STATUSES / PHONE_SEND_KEYS. */
export const SEND_STATUSES = ["previewed", "blocked"];
export const PHONE_SEND_KEYS = [
  "id",
  "taskId",
  "event",
  "title",
  "body",
  "priority",
  "mode",
  "delivered",
  "approvalId",
  "status",
  "note",
  "ranAt",
];

/** Mirrors FORBIDDEN_PHONE_KEYS in lib/pulse/phone-dispatch.ts. */
export const FORBIDDEN_PHONE_KEYS = [
  "reply",
  "replies",
  "inbound",
  "incoming",
  "received",
  "message_in",
  "command",
  "cmd",
  "exec",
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
];

const OUTBOUND_EVENT_SET = new Set(OUTBOUND_EVENTS);
const FORBIDDEN_PHONE_KEY_SET = new Set(FORBIDDEN_PHONE_KEYS);
const PHONE_SEND_KEY_SET = new Set(PHONE_SEND_KEYS);
const SEND_STATUS_SET = new Set(SEND_STATUSES);

/** MIRRORS isOutboundEvent. */
export function isOutboundEvent(event) {
  return OUTBOUND_EVENT_SET.has(event);
}

/** MIRRORS dispatchSend — builds a dry-run PhoneSendRecord. */
export function dispatchSend(id, event, ctx, approvalId, ranAt) {
  if (!isOutboundEvent(event)) {
    return {
      id,
      taskId: ctx.taskId,
      event: "task-started",
      title: "(blocked)",
      body: `event "${event}" is not one of the 5 allowed outbound events`,
      priority: "normal",
      mode: "dry-run",
      delivered: false,
      approvalId,
      status: "blocked",
      note: `blocked — "${event}" is not in the outbound allowlist`,
      ranAt,
    };
  }
  const rendered = renderTemplate(event, ctx);
  return {
    id,
    taskId: ctx.taskId,
    event,
    title: rendered.title,
    body: rendered.body,
    priority: rendered.priority,
    mode: "dry-run",
    delivered: false,
    approvalId,
    status: "previewed",
    note: "dry-run — the outbound summary was rendered; nothing was transmitted",
    ranAt,
  };
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS validatePhoneSendRecord. */
export function validatePhoneSendRecord(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["phone send record is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_PHONE_KEY_SET.has(lower)) {
      errors.push(`${key}: inbound/imperative/secret key forbidden`);
    } else if (!PHONE_SEND_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.event !== "string" || !OUTBOUND_EVENT_SET.has(raw.event))
    errors.push("event: not one of the 5 outbound events");
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing");
  if (typeof raw.body !== "string" || raw.body.length === 0) errors.push("body: missing");
  if (raw.priority !== "attention" && raw.priority !== "normal")
    errors.push("priority: not attention/normal");
  if (raw.mode !== "dry-run") errors.push("mode: must be the literal 'dry-run'");
  if (raw.delivered !== false) errors.push("delivered: must be the literal false");
  if (raw.approvalId !== null && (typeof raw.approvalId !== "string" || raw.approvalId.length === 0))
    errors.push("approvalId: must be a non-empty string or null");
  if (typeof raw.status !== "string" || !SEND_STATUS_SET.has(raw.status))
    errors.push("status: not previewed/blocked");
  if (typeof raw.note !== "string") errors.push("note: missing");
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt)))
    errors.push("ranAt: not an ISO-8601 timestamp");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, record: raw };
}

/** MIRRORS parsePhoneSendLog. */
export function parsePhoneSendLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validatePhoneSendRecord(parsed);
    if (v.valid) out.push(v.record);
  }
  return out;
}

/** Append one PhoneSendRecord. Path-bounded to `.pulseos/`. */
export function appendPhoneSend(record, logPath = PHONE_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(PHONE_LOG_PATH) && !target.startsWith(resolve(PHONE_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(record)}\n`, "utf8");
  return record;
}

// ── The real, read-only OpenClaw probe ──────────────────────────────────────

/**
 * Probe the local OpenClaw install — READ-ONLY. It scans `PATH` for an
 * `openclaw` executable and checks for `~/.openclaw/openclaw.json`. It spawns
 * nothing and opens no socket; the deeper gates (canonical build, Full Disk
 * Access, gateway, iMessage health) need a running OpenClaw, so they are kept
 * honestly `false` — unverified, never assumed.
 */
export function probeOpenClaw() {
  const pathDirs = (process.env.PATH ?? "").split(":").filter(Boolean);
  let cliPresent = false;
  for (const dir of pathDirs) {
    try {
      if (existsSync(join(dir, "openclaw"))) {
        cliPresent = true;
        break;
      }
    } catch {
      /* unreadable PATH entry — skip */
    }
  }
  const configPresent = existsSync(join(homedir(), ".openclaw", "openclaw.json"));
  return {
    cliPresent,
    configPresent,
    canonicalBuild: false,
    fullDiskAccess: false,
    gatewayReachable: false,
    imessageHealthy: false,
  };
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
        "pulse-phone — PulseOS Phase 17 outbound phone-notification CLI",
        "",
        "  probe                          read-only OpenClaw install check",
        "  send --event <e> --task <id> --detail <d> [--approval <id>]",
        "  list                           print recorded phone sends",
        "",
        `events: ${OUTBOUND_EVENTS.join(" | ")}`,
        "Outbound-only, dry-run — nothing is transmitted, nothing is received.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "probe") {
    const p = probeOpenClaw();
    console.log("── OpenClaw probe (read-only) ────────────────────────────────");
    console.log(`  openclaw CLI on PATH    : ${p.cliPresent}`);
    console.log(`  ~/.openclaw/openclaw.json: ${p.configPresent}`);
    console.log(`  canonical build         : ${p.canonicalBuild} (unverified)`);
    console.log(`  Full Disk Access        : ${p.fullDiskAccess} (unverified)`);
    console.log(`  gateway reachable       : ${p.gatewayReachable} (not probed)`);
    console.log(`  iMessage healthy        : ${p.imessageHealthy} (unverified)`);
    console.log("");
    console.log(
      "live send: NOT available — dry-run only. Live outbound send needs Parth " +
        "approval + a fresh Codex review (transport.ts gates).",
    );
    process.exit(0);
  }

  if (cmd === "send") {
    const event = flags.event;
    const taskId = flags.task;
    const detail = flags.detail && flags.detail !== "true" ? flags.detail : "";
    const approvalId = flags.approval && flags.approval !== "true" ? flags.approval : null;

    if (!taskId || taskId === "true") {
      console.error("send needs --task <task-id>");
      process.exit(2);
    }
    if (!event || event === "true") {
      console.error(`send needs --event <one of: ${OUTBOUND_EVENTS.join(", ")}>`);
      process.exit(2);
    }

    const id = `snd:${Date.now()}`;
    const record = dispatchSend(id, event, { taskId, detail }, approvalId, new Date().toISOString());
    const validation = validatePhoneSendRecord(record);
    if (!validation.valid) {
      console.error("internal error — built an invalid PhoneSendRecord:");
      for (const e of validation.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    appendPhoneSend(validation.record);

    if (record.status === "blocked") {
      console.error(record.note);
      console.log(`recorded blocked send ${id} -> ${PHONE_LOG_PATH}`);
      process.exit(1);
    }
    const tag = record.priority === "attention" ? "[!]" : "[ ]";
    console.log(`dry-run send (nothing transmitted):`);
    console.log(`  ${tag} ${record.title} — ${record.taskId}: ${record.body}`);
    console.log(`recorded ${id} -> ${PHONE_LOG_PATH}`);
    process.exit(0);
  }

  if (cmd === "list") {
    if (!existsSync(PHONE_LOG_PATH)) {
      console.log("phone-sends log is empty");
      process.exit(0);
    }
    const records = parsePhoneSendLog(readFileSync(PHONE_LOG_PATH, "utf8"));
    if (records.length === 0) {
      console.log("phone-sends log has no valid records");
      process.exit(0);
    }
    for (const r of records) {
      console.log(`  [${r.status}] ${r.id} · ${r.event} · ${r.mode} · delivered=${r.delivered}`);
      console.log(`      ${r.title} — ${r.body}`);
    }
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: probe | send | list)`);
  process.exit(2);
}
