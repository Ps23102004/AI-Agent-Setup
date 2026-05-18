/**
 * pulse-emit — PulseOS Phase 3, Slice 1: the workflow event emitter.
 *
 * Appends ONE schema-valid, non-imperative PulseEvent to a local, bounded,
 * git-ignored telemetry log. This is the AI OS "operator-local telemetry
 * exception" — see docs/ai-os/governance/pulseos-telemetry-exception.md and
 * docs/ai-os/pulseos/11-phase-3-event-emitter.md.
 *
 * It is invoked MANUALLY by the workflow operator. It does exactly one thing:
 * validate an event and append it. It must NEVER:
 *   - run a shell command, spawn a subprocess, or touch the network;
 *   - write any path outside the .pulseos/ telemetry dir;
 *   - edit or delete an existing event (it only appends; the cap trims oldest);
 *   - trigger, schedule, or act on anything.
 * PulseOS itself never calls this — only the operator does.
 *
 * Usage:  node scripts/pulse-emit.mjs '<event-json>'
 *   e.g.  node scripts/pulse-emit.mjs '{"id":"evt-...","seq":0,"ts":"2026-05-18T10:00:00Z",
 *           "type":"task.created","task_id":"t1","rail":"claude",
 *           "summary":"task created","severity":"info","payload":{}}'
 */

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Hardcoded destination — local, git-ignored, bounded, non-authoritative. */
export const LOG_DIR = resolve(HERE, "..", ".pulseos");
export const LOG_PATH = join(LOG_DIR, "events.jsonl");

/** Count cap — the log keeps at most the most-recent MAX_EVENTS events. */
export const MAX_EVENTS = 2000;

/**
 * Event vocabulary — mirrors lib/pulse/schema.ts. The contract test
 * (pulse-emit.test.ts) asserts parity, so drift fails CI.
 */
export const EVENT_TYPES = [
  "task.created",
  "agent.started",
  "agent.message",
  "agent.handoff",
  "file.touched",
  "gitnexus.analysis",
  "codex.plan.ready",
  "claude.execution.started",
  "test.started",
  "test.failed",
  "test.passed",
  "human.approval.required",
  "phone.report.sent",
  "memory.updated",
  "task.completed",
];
export const RAILS = [
  "codex",
  "claude",
  "gitnexus",
  "research",
  "local-llm",
  "memory",
  "phone",
  "dashboard",
  "validation",
];
export const SEVERITIES = ["info", "warn", "error"];

/**
 * Payload keys that would make an event imperative, authority-bearing, or
 * secret-bearing — forbidden. Events describe what happened; they never
 * instruct, authorize, or carry credentials.
 */
export const FORBIDDEN_PAYLOAD_KEYS = [
  "command",
  "cmd",
  "exec",
  "run",
  "script",
  "shell",
  "eval",
  "action",
  "dispatch",
  "callback",
  "webhook",
  "approve",
  "approved",
  "authorize",
  "authorized",
  "grant",
  "permission",
  "secret",
  "token",
  "apikey",
  "api_key",
  "password",
  "credential",
  "next_action",
  "nextstep",
  "next_step",
];

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate a raw value as an emittable PulseEvent. Checks the envelope and
 * enforces the non-imperative payload rule. Returns every problem found.
 */
export function validateEmittable(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["event is not an object"] };

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (!Number.isInteger(raw.seq) || raw.seq < 0) errors.push("seq: not a non-negative integer");
  if (typeof raw.ts !== "string" || Number.isNaN(Date.parse(raw.ts)))
    errors.push("ts: not an ISO-8601 timestamp");
  if (!EVENT_TYPES.includes(raw.type)) errors.push("type: not one of the 15 event types");
  if (typeof raw.task_id !== "string" || raw.task_id.length === 0) errors.push("task_id: missing");
  if (!RAILS.includes(raw.rail)) errors.push("rail: not one of the 9 rails");
  if (typeof raw.summary !== "string" || raw.summary.length === 0) errors.push("summary: missing");
  else if (raw.summary.length > 240) errors.push("summary: longer than 240 chars");
  if (!SEVERITIES.includes(raw.severity)) errors.push("severity: not info/warn/error");

  if (!isPlainObject(raw.payload)) {
    errors.push("payload: not an object");
  } else {
    for (const key of Object.keys(raw.payload)) {
      if (FORBIDDEN_PAYLOAD_KEYS.includes(key.toLowerCase())) {
        errors.push(`payload.${key}: imperative/authority/secret key forbidden — events describe, never instruct`);
      }
      const val = raw.payload[key];
      if (isPlainObject(val) || Array.isArray(val)) {
        errors.push(`payload.${key}: nested objects/arrays not allowed — payload values must be scalar facts`);
      }
    }
  }

  return errors.length > 0 ? { valid: false, errors } : { valid: true, event: raw };
}

/** Pure: trim a list of log lines to at most `max`, keeping the most recent. */
export function trimToCap(lines, max) {
  return lines.length > max ? lines.slice(lines.length - max) : lines;
}

/**
 * Emit one event: validate it, then append a single JSONL line to the
 * telemetry log, then apply the count cap. `logPath` is for tests only and is
 * confined to the .pulseos/ dir; the operator/CLI always uses LOG_PATH.
 * Throws on an invalid event or a path outside .pulseos/.
 */
export function emit(event, logPath = LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(LOG_PATH) && !target.startsWith(resolve(LOG_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ telemetry dir`);
  }

  const result = validateEmittable(event);
  if (!result.valid) {
    throw new Error(`invalid event — ${result.errors.join("; ")}`);
  }

  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(result.event)}\n`, "utf8");

  // Cap: trim oldest lines only — retained events are never edited.
  try {
    const lines = readFileSync(target, "utf8").split("\n").filter((l) => l.trim().length > 0);
    const capped = trimToCap(lines, MAX_EVENTS);
    if (capped.length !== lines.length) {
      writeFileSync(target, `${capped.join("\n")}\n`, "utf8");
    }
  } catch {
    // a cap failure must not lose the appended event — leave the log as-is.
  }

  return result.event;
}

// ── CLI ─────────────────────────────────────────────────────────────────────
if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const arg = process.argv[2];
  if (!arg) {
    console.error("usage: node scripts/pulse-emit.mjs '<event-json>'");
    process.exit(2);
  }
  let parsed;
  try {
    parsed = JSON.parse(arg);
  } catch (err) {
    console.error(`not valid JSON: ${err.message}`);
    process.exit(2);
  }
  try {
    const event = emit(parsed);
    console.log(`emitted ${event.type} (${event.id}) -> ${LOG_PATH}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
