/**
 * PulseOS — Phase 17: outbound phone-notification dispatch.
 *
 * Phase 13 (`transport.ts`) gave PulseOS a dry-run transport and an honest
 * OpenClaw readiness verdict. Phase 17 adds the **dispatch + audit layer**: a
 * `PhoneSendRecord` for each outbound notification, the 5 allowed workflow
 * events, and the rule that decides dry-run vs live.
 *
 * It is OUTBOUND-ONLY and dry-run by construction:
 *
 *   - `SendMode` has exactly one value — `"dry-run"`. A live mode is not
 *     representable; "this reached a phone" (`delivered`) is the literal
 *     `false`. A real send is a separate, Codex- and Parth-gated build.
 *   - `decideSend` consults `evaluateTransportReadiness`. Because two gates
 *     (Parth approval, fresh Codex review) are human decisions, `realSend` is
 *     structurally `false` — so dispatch is ALWAYS dry-run, by construction.
 *   - The 5 outbound events are a fixed allowlist — a subset of the 8 Phase 13
 *     templates. PulseOS notifies on workflow checkpoints; nothing else.
 *   - There is NO inbound path: no reply field, no incoming message, no command
 *     grammar, no parser. A `PhoneSendRecord` carries an outbound summary and an
 *     audit outcome; it never receives. A forbidden-key guard enforces this.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "outbound-only; no inbound reads, no reply parser, no command grammar; every
 * send has dry-run preview, approval record, and audit result").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import {
  evaluateTransportReadiness,
  renderTemplate,
  type OpenClawProbe,
  type TemplateContext,
  type TransportReadiness,
} from "./transport";

// ── Outbound events ─────────────────────────────────────────────────────────

/**
 * The 5 outbound workflow events PulseOS may notify on — a fixed allowlist, a
 * subset of the 8 Phase 13 templates. These are the checkpoints a human wants
 * pushed: a run started, tests passed/failed, an approval is needed, a run
 * finished. Each key is a valid `TemplateKey`.
 */
export const OUTBOUND_EVENTS = [
  "task-started",
  "tests-passed",
  "tests-failed",
  "approval-needed",
  "task-completed",
] as const;
export type OutboundEvent = (typeof OUTBOUND_EVENTS)[number];

const OUTBOUND_EVENT_SET: ReadonlySet<string> = new Set(OUTBOUND_EVENTS);

/** Whether `event` is one of the 5 allowed outbound events. */
export function isOutboundEvent(event: string): event is OutboundEvent {
  return OUTBOUND_EVENT_SET.has(event);
}

// ── Send mode ───────────────────────────────────────────────────────────────

/**
 * A send's mode. Phase 17 has exactly one — `"dry-run"`. A `"live"` value is
 * not representable: a live send cannot be constructed by mistake. Enabling
 * live send is a deliberate, separately-reviewed type change.
 */
export type SendMode = "dry-run";

/** A send's audit status: a dry-run produced a preview, or the request was blocked. */
export const SEND_STATUSES = ["previewed", "blocked"] as const;
export type SendStatus = (typeof SEND_STATUSES)[number];

// ── The send record ─────────────────────────────────────────────────────────

/**
 * One outbound phone-notification send — an append-only AUDIT record. It
 * describes a checkpoint notification that was previewed (dry-run). It is a
 * SEPARATE local shape — never a `PulseEvent`, `ApprovalIntent`, or
 * `ActionRequest` — and it carries NO inbound field.
 */
export interface PhoneSendRecord {
  id: string;
  /** The run this notification concerns. */
  taskId: string;
  event: OutboundEvent;
  /** The rendered outbound title — what a real send WOULD transmit. */
  title: string;
  /** The rendered outbound body. */
  body: string;
  priority: "attention" | "normal";
  /** Always `"dry-run"` — Phase 17 has no other mode. */
  mode: SendMode;
  /** Always `false` — Phase 17 transmits nothing. */
  delivered: false;
  /** The `ApprovalIntent` this send references, or `null` (a routine checkpoint needs none). */
  approvalId: string | null;
  status: SendStatus;
  /** An honest one-line note. */
  note: string;
  /** ISO-8601 — when the send was dispatched (previewed). */
  ranAt: string;
}

/** The exact set of allowed `PhoneSendRecord` keys — anything else is rejected. */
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
] as const;

/**
 * Keys a `PhoneSendRecord` must NEVER carry. Beyond the usual imperative/secret
 * keys, this guard rejects every INBOUND shape — `reply`, `incoming`, `command`,
 * `inbound`, … — so an inbound channel cannot be smuggled into the record.
 */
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
] as const;

const FORBIDDEN_PHONE_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_PHONE_KEYS);
const PHONE_SEND_KEY_SET: ReadonlySet<string> = new Set(PHONE_SEND_KEYS);
const SEND_STATUS_SET: ReadonlySet<string> = new Set(SEND_STATUSES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── The send decision ───────────────────────────────────────────────────────

/** The outcome of `decideSend` — the mode a send will run in, and why. */
export interface SendDecision {
  mode: SendMode;
  /** Whether a real outbound send is available — structurally `false` in Phase 17. */
  realSendAvailable: false;
  reason: string;
}

/**
 * Decide how a send runs, from an OpenClaw probe. Pure. The decision is ALWAYS
 * `dry-run`: `evaluateTransportReadiness` keeps `realSendAvailable` structurally
 * `false` (two gates — Parth approval, fresh Codex review — are human
 * decisions). This function exists so the posture is explicit, not so a branch
 * can ever flip to live.
 */
export function decideSend(probe: OpenClawProbe): SendDecision {
  const readiness: TransportReadiness = evaluateTransportReadiness(probe);
  const unmet = readiness.gates.filter((g) => !g.met).length;
  // The first two gates — Parth approval, a fresh Codex review — are human
  // decisions, never probe facts, so `unmet` is never 0: the reason ALWAYS
  // cites the structural gate, and a live branch is unreachable.
  return {
    mode: "dry-run",
    realSendAvailable: false,
    reason:
      "dry-run — live outbound send needs Parth approval and a fresh Codex review; " +
      `${unmet} of ${readiness.gates.length} transport gates unmet`,
  };
}

// ── Dispatch (the dry-run preview) ──────────────────────────────────────────

/**
 * Dispatch an outbound notification — a dry-run that renders the message and
 * builds a `PhoneSendRecord`. Pure: it transmits nothing. An event outside the
 * 5-event allowlist yields a `blocked` record (still auditable). `ranAt` is
 * passed in, not read from the clock, so dispatch is fully unit-testable.
 */
export function dispatchSend(
  id: string,
  event: string,
  ctx: TemplateContext,
  approvalId: string | null,
  ranAt: string,
): PhoneSendRecord {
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

// ── Validation ──────────────────────────────────────────────────────────────

export type PhoneSendValidation =
  | { valid: true; record: PhoneSendRecord }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `PhoneSendRecord`: shape, the forbidden/inbound-key
 * guard, and the dry-run invariants — `mode` must be `"dry-run"` and
 * `delivered` must be the literal `false`. A record that fails any check is
 * rejected; the dashboard never displays an unvalidated send.
 */
export function validatePhoneSendRecord(raw: unknown): PhoneSendValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["phone send record is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_PHONE_KEY_SET.has(lower)) {
      errors.push(
        `${key}: inbound/imperative/secret key forbidden — a phone send is outbound-only, never receives`,
      );
    } else if (!PHONE_SEND_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 12 PhoneSendRecord fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or not a non-empty string");
  }
  if (typeof raw.event !== "string" || !OUTBOUND_EVENT_SET.has(raw.event)) {
    errors.push("event: not one of the 5 outbound events");
  }
  if (typeof raw.title !== "string" || raw.title.length === 0) {
    errors.push("title: missing or empty");
  }
  if (typeof raw.body !== "string" || raw.body.length === 0) {
    errors.push("body: missing or empty");
  }
  if (raw.priority !== "attention" && raw.priority !== "normal") {
    errors.push("priority: not attention/normal");
  }
  if (raw.mode !== "dry-run") {
    errors.push("mode: must be the literal 'dry-run' — Phase 17 has no live mode");
  }
  if (raw.delivered !== false) {
    errors.push("delivered: must be the literal false — Phase 17 transmits nothing");
  }
  if (raw.approvalId !== null && (typeof raw.approvalId !== "string" || raw.approvalId.length === 0)) {
    errors.push("approvalId: must be a non-empty string or null");
  }
  if (typeof raw.status !== "string" || !SEND_STATUS_SET.has(raw.status)) {
    errors.push("status: not one of previewed/blocked");
  }
  if (typeof raw.note !== "string") {
    errors.push("note: missing (use an empty string when none)");
  }
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt as string))) {
    errors.push("ranAt: missing or not an ISO-8601 timestamp");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, record: raw as unknown as PhoneSendRecord };
}

/**
 * Parse the JSONL phone-send log (`.pulseos/phone-sends.jsonl`). Read-only and
 * lenient — a line that does not parse, or that fails validation, is skipped.
 * Pure.
 */
export function parsePhoneSendLog(text: string): PhoneSendRecord[] {
  const out: PhoneSendRecord[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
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
