/**
 * PulseOS — Phase 26: real outbound phone notification (the pure half).
 *
 * Phase 17 (`phone-dispatch.ts`) made phone notifications dry-run BY
 * CONSTRUCTION — a live mode was not representable. Phase 26 builds the
 * **gated live path**: a stricter OpenClaw/iMessage readiness proof, and a
 * live-send record that can represent a real `delivered` outcome — but ONLY
 * when every readiness gate is met. Until then it stays dry-run.
 *
 * Outbound-only, by construction:
 *
 *   - There is NO inbound path — no reply field, no incoming message, no
 *     command grammar, no parser, no Messages-history read. The forbidden-key
 *     guard (carried from Phase 17) rejects every inbound shape.
 *   - The live path is **all-or-nothing**: `evaluatePhoneLiveReadiness` returns
 *     `mode: "live"` only when EVERY gate is met. One unmet or unknown gate ⇒
 *     `dry-run`. Codex's rule: "if any gate is unknown, remain dry-run".
 *   - One notification CLASS only — `LIVE_OUTBOUND_EVENTS`, a 2-event subset of
 *     the Phase 17 allowlist (checkpoint notifications). No freeform body.
 *   - The recipient is an allowlist LABEL, never an arbitrary number. The pure
 *     module never holds a phone number; the CLI resolves the label to a
 *     target at send time and the record stores only the label.
 *
 * This module is the pure half — the gates, the readiness verdict, the
 * `PhoneLiveSendRecord`, and validation. The real probe, the OpenClaw
 * `execFile` send, and the append are in the CLI (`scripts/pulse-phone-live.mjs`).
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-24-27.md (Codex boundary —
 * "stricter readiness proof; every gate must pass; one outbound class; dry-run
 * if any gate is unknown; no inbound, no reply parser, no arbitrary recipient").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import { renderTemplate, type TemplateContext } from "./transport";

// ── The one live outbound class ─────────────────────────────────────────────

/**
 * The notification events Phase 26 may send LIVE — a 2-event subset of the
 * Phase 17 `OUTBOUND_EVENTS` allowlist. Both are checkpoint notifications a
 * human wants pushed; neither carries a freeform body (the template renders a
 * bounded summary). Every other event stays dry-run-only.
 */
export const LIVE_OUTBOUND_EVENTS = ["task-completed", "approval-needed"] as const;
export type LiveOutboundEvent = (typeof LIVE_OUTBOUND_EVENTS)[number];

const LIVE_OUTBOUND_EVENT_SET: ReadonlySet<string> = new Set(LIVE_OUTBOUND_EVENTS);

/** Whether `event` is one of the live-eligible outbound classes. */
export function isLiveOutboundEvent(event: string): event is LiveOutboundEvent {
  return LIVE_OUTBOUND_EVENT_SET.has(event);
}

// ── The readiness probe ─────────────────────────────────────────────────────

/**
 * The observed facts a live-readiness probe supplies. Every field is an
 * observation, never an instruction — the probe looks, it never configures,
 * installs, or sends. A field the probe could not verify must be reported
 * `false` (unknown ⇒ unmet ⇒ dry-run).
 */
export interface PhoneLiveProbe {
  /** The `openclaw` CLI is on PATH. */
  cliPresent: boolean;
  /** `~/.openclaw/openclaw.json` exists. */
  configPresent: boolean;
  /** The detected CLI version string. */
  version: string;
  /** The install is the canonical OpenClaw build, not the stale global one. */
  canonicalBuild: boolean;
  /** The gateway answered a read-only loopback probe. */
  gatewayReachable: boolean;
  /** Messages.app Full Disk Access is confirmed for the iMessage provider. */
  fullDiskAccess: boolean;
  /** The iMessage channel is verified healthy. */
  imessageHealthy: boolean;
  /** A verified recipient is on the PulseOS recipient allowlist. */
  recipientAllowlisted: boolean;
  /** An active `ApprovalGrant` authorises a live phone send. */
  approvalGrantActive: boolean;
  /** The operator passed the explicit `--live` flag. */
  operatorLiveFlag: boolean;
}

/** One readiness gate that must clear before a live send is permitted. */
export interface PhoneLiveGate {
  id: string;
  label: string;
  met: boolean;
  note: string;
}

/** The live-readiness verdict — the gate matrix and the resulting mode. */
export interface PhoneLiveReadiness {
  /** The 9 gates, in evaluation order. */
  gates: PhoneLiveGate[];
  /** How many gates are unmet. */
  unmetCount: number;
  /** Whether EVERY gate is met — the only way `mode` becomes `live`. */
  allGatesMet: boolean;
  /** `live` only when `allGatesMet`; `dry-run` otherwise. */
  mode: "live" | "dry-run";
  /** Equal to `allGatesMet` — whether a real outbound send is permitted. */
  realSendAvailable: boolean;
  summary: string;
}

/**
 * Evaluate live-send readiness from a probe. Pure: it reports the gate matrix;
 * it never sends. The verdict is **all-or-nothing** — `mode` is `live` only
 * when every one of the 9 gates is met. A single unmet gate (including any the
 * probe could not verify, reported `false`) keeps the mode `dry-run`.
 */
export function evaluatePhoneLiveReadiness(probe: PhoneLiveProbe): PhoneLiveReadiness {
  const gates: PhoneLiveGate[] = [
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

// ── The live-send record ────────────────────────────────────────────────────

/**
 * A live-send audit status:
 *  - `delivered` — a live send was attempted AND OpenClaw reported success.
 *  - `failed`    — a live send was attempted but failed (the record is honest).
 *  - `dry-run`   — readiness gates unmet; the message was rendered, not sent.
 *  - `blocked`   — the request was rejected (event not live-eligible).
 */
export const LIVE_SEND_STATUSES = ["delivered", "failed", "dry-run", "blocked"] as const;
export type LiveSendStatus = (typeof LIVE_SEND_STATUSES)[number];

export const LIVE_SEND_MODES = ["live", "dry-run"] as const;
export type LiveSendMode = (typeof LIVE_SEND_MODES)[number];

/**
 * One outbound live-send attempt — an append-only AUDIT record. It honestly
 * records whether a checkpoint notification was `delivered`, `failed`,
 * previewed (`dry-run`), or `blocked`. It is a SEPARATE local shape — never a
 * `PulseEvent`, `ApprovalIntent`, or `ActionRequest` — and it carries NO
 * inbound field.
 */
export interface PhoneLiveSendRecord {
  id: string;
  /** The run this notification concerns. */
  taskId: string;
  event: LiveOutboundEvent;
  /** The recipient ALLOWLIST LABEL — never a raw phone number. */
  recipientLabel: string;
  /** The rendered outbound title. */
  title: string;
  /** The rendered outbound body. */
  body: string;
  priority: "attention" | "normal";
  /** `live` (a real send was attempted) or `dry-run` (rendered, not sent). */
  mode: LiveSendMode;
  /** Whether the message actually reached a phone — honest. `false` for dry-run. */
  delivered: boolean;
  status: LiveSendStatus;
  /** How many readiness gates were met when the send was decided. */
  gatesMet: number;
  /** The total number of readiness gates. */
  gatesTotal: number;
  /** An honest one-line note — what happened. */
  note: string;
  /** ISO-8601 — when the send was dispatched. */
  ranAt: string;
}

/** The exact set of allowed `PhoneLiveSendRecord` keys. */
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
] as const;

/**
 * Keys a `PhoneLiveSendRecord` must NEVER carry. Beyond the imperative/secret
 * keys, this guard rejects every INBOUND shape — `reply`, `incoming`,
 * `command`, … — so an inbound channel can never be smuggled in. It also
 * rejects `target`, `number`, and `phone` so a raw phone number cannot be
 * stored: the record holds only the allowlist LABEL.
 */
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
] as const;

const PHONE_LIVE_KEY_SET: ReadonlySet<string> = new Set(PHONE_LIVE_KEYS);
const FORBIDDEN_PHONE_LIVE_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_PHONE_LIVE_KEYS);
const LIVE_SEND_STATUS_SET: ReadonlySet<string> = new Set(LIVE_SEND_STATUSES);
const LIVE_SEND_MODE_SET: ReadonlySet<string> = new Set(LIVE_SEND_MODES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── Dispatch (pure record construction) ─────────────────────────────────────

/** The live-send outcome the CLI supplies after a real OpenClaw send attempt. */
export interface LiveSendOutcome {
  delivered: boolean;
  status: Extract<LiveSendStatus, "delivered" | "failed">;
  note: string;
}

/**
 * Build a `PhoneLiveSendRecord`. Pure — it transmits nothing. The mode is
 * decided by `readiness`: a `dry-run` readiness always yields a `dry-run`
 * record (`delivered: false`). A `live` readiness yields a `live` record
 * reflecting the `outcome` the CLI obtained from the real send. An event
 * outside `LIVE_OUTBOUND_EVENTS` yields a `blocked` record. `ranAt` is passed
 * in, so dispatch is fully unit-testable.
 */
export function dispatchLiveSend(
  id: string,
  event: string,
  ctx: TemplateContext,
  recipientLabel: string,
  readiness: PhoneLiveReadiness,
  ranAt: string,
  outcome: LiveSendOutcome | null,
): PhoneLiveSendRecord {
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

  // Dry-run — readiness gates unmet, or the CLI obtained no live outcome.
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

  // Live — every gate met; the record reflects the real send outcome.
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

// ── Validation ──────────────────────────────────────────────────────────────

export type PhoneLiveValidation =
  | { valid: true; record: PhoneLiveSendRecord }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `PhoneLiveSendRecord`: the exact-key guard, the
 * forbidden / inbound / phone-number-key guard, and the consistency
 * invariants — a `dry-run` record must have `delivered: false`, and a
 * `delivered` record must have `mode: "live"` and `delivered: true`. A record
 * that fails any check is rejected.
 */
export function validatePhoneLiveSendRecord(raw: unknown): PhoneLiveValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["phone live-send record is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_PHONE_LIVE_KEY_SET.has(lower)) {
      errors.push(
        `${key}: inbound/imperative/secret/phone-number key forbidden — a live send is outbound-only and stores no raw number`,
      );
    } else if (!PHONE_LIVE_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the ${PHONE_LIVE_KEYS.length} PhoneLiveSendRecord fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or empty");
  }
  if (typeof raw.event !== "string" || !LIVE_OUTBOUND_EVENT_SET.has(raw.event)) {
    errors.push("event: not one of the live-eligible outbound classes");
  }
  if (typeof raw.recipientLabel !== "string" || raw.recipientLabel.length === 0) {
    errors.push("recipientLabel: missing or empty");
  }
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing or empty");
  if (typeof raw.body !== "string" || raw.body.length === 0) errors.push("body: missing or empty");
  if (raw.priority !== "attention" && raw.priority !== "normal") {
    errors.push("priority: not attention/normal");
  }
  if (typeof raw.mode !== "string" || !LIVE_SEND_MODE_SET.has(raw.mode)) {
    errors.push("mode: not one of live/dry-run");
  }
  if (typeof raw.delivered !== "boolean") {
    errors.push("delivered: must be a boolean");
  }
  if (typeof raw.status !== "string" || !LIVE_SEND_STATUS_SET.has(raw.status)) {
    errors.push("status: not one of delivered/failed/dry-run/blocked");
  }
  if (typeof raw.gatesMet !== "number" || raw.gatesMet < 0) {
    errors.push("gatesMet: not a non-negative number");
  }
  if (typeof raw.gatesTotal !== "number" || raw.gatesTotal <= 0) {
    errors.push("gatesTotal: not a positive number");
  }
  if (typeof raw.note !== "string") {
    errors.push("note: missing (use an empty string when none)");
  }
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt as string))) {
    errors.push("ranAt: missing or not an ISO-8601 timestamp");
  }

  // Consistency — a dry-run never delivered; a delivery is always a live send.
  if (raw.mode === "dry-run" && raw.delivered === true) {
    errors.push("delivered: a dry-run record must have delivered=false");
  }
  if (raw.status === "dry-run" && raw.mode !== "dry-run") {
    errors.push("status: a 'dry-run' status requires mode 'dry-run'");
  }
  if (raw.delivered === true && raw.mode !== "live") {
    errors.push("delivered: delivered=true requires mode 'live'");
  }
  if (raw.status === "delivered" && raw.delivered !== true) {
    errors.push("status: a 'delivered' status requires delivered=true");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, record: raw as unknown as PhoneLiveSendRecord };
}

/**
 * Parse the JSONL live-send log (`.pulseos/phone-live-sends.jsonl`). Read-only
 * and lenient — a line that does not parse, or fails validation, is skipped.
 * Pure.
 */
export function parsePhoneLiveSendLog(text: string): PhoneLiveSendRecord[] {
  const out: PhoneLiveSendRecord[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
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

// ── Summary ─────────────────────────────────────────────────────────────────

/** Counts of a live-send log — delivered / failed / dry-run / blocked. */
export interface PhoneLiveSummary {
  total: number;
  delivered: number;
  failed: number;
  dryRun: number;
  blocked: number;
}

/** Summarize a live-send log. Pure — counts only; it triggers nothing. */
export function summarizePhoneLiveSends(records: PhoneLiveSendRecord[]): PhoneLiveSummary {
  return {
    total: records.length,
    delivered: records.filter((r) => r.status === "delivered").length,
    failed: records.filter((r) => r.status === "failed").length,
    dryRun: records.filter((r) => r.status === "dry-run").length,
    blocked: records.filter((r) => r.status === "blocked").length,
  };
}
