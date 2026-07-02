/**
 * PulseOS — Phase 9: notification-only model.
 *
 * Phase 9 lets PulseOS *describe* a workflow checkpoint as a short, outbound-
 * shaped notification summary. It is notification-ONLY and send-DISABLED:
 *
 *   - A `NotificationRecord` is a SEPARATE local record type — never a
 *     `PulseEvent`. Codex flagged that changing `PulseEvent` is HIGH risk (19
 *     importers, 23 files); the notification model deliberately stays off that
 *     type (docs/ai-os/pulseos/codex-review-phases-9-12.md).
 *   - The only delivery channel is `"mock"`. The notifier exposes a `dryRun`
 *     surface only — there is NO `send` method anywhere in this module.
 *   - There is NO inbound path: no reply field, no command field, no parser.
 *     A `NotificationRecord` describes a checkpoint; it never instructs.
 *
 * Real outbound phone/iMessage send is Parth-gated and needs a fresh Codex
 * review (docs/ai-os/pulseos/19-phases-9-12-roadmap.md,
 * docs/ai-os/pulseos/20-phase-9-notification-only.md).
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import type { PulseEvent } from "./schema";

// ── Kinds ───────────────────────────────────────────────────────────────────

/**
 * The 5 notification checkpoints — and ONLY these notify
 * (docs/ai-os/pulseos/07-phone-reporting.md "five checkpoints only"). Every
 * other event type produces no notification: the anti-spam rule.
 */
export const NOTIFICATION_KINDS = [
  "task-start",
  "checkpoint",
  "blocked",
  "approval-required",
  "completion",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

/** Attention-grade kinds get a louder priority; the rest are normal. */
export type NotificationPriority = "attention" | "normal";

/**
 * The delivery channel. Phase 9 has exactly one — `"mock"` — and it transmits
 * nothing. A real channel (iMessage/OpenClaw) is Parth-gated; adding one is a
 * deliberate, separately-reviewed type change, not a silent extension.
 */
export type NotificationChannel = "mock";

// ── Bounds ──────────────────────────────────────────────────────────────────

/** Title cap — a short headline. */
export const NOTIFICATION_TITLE_MAX = 80;
/** Body cap — one or two lines (the phone-reporting message cap). */
export const NOTIFICATION_BODY_MAX = 240;
/** Rendered single-line cap — tag + title + task + body, bounded. */
export const NOTIFICATION_LINE_MAX = 400;

// ── Record ──────────────────────────────────────────────────────────────────

/**
 * One notification — a description of a workflow checkpoint a human should
 * see. It is a SEPARATE local shape from `PulseEvent`: it carries no `seq`, no
 * event `type`, no free-form `payload`, and crucially no inbound/imperative
 * field. It describes; it never instructs and never receives.
 */
export interface NotificationRecord {
  /** Stable id — `ntf:<sourceEventId>`. One notification per checkpoint event. */
  id: string;
  kind: NotificationKind;
  /** The run this checkpoint belongs to. */
  taskId: string;
  /** Provenance: the `PulseEvent` this was derived from. A read-only reference. */
  sourceEventId: string;
  /** Source event timestamp (ISO-8601). */
  ts: string;
  /** Short headline — at most `NOTIFICATION_TITLE_MAX` chars. */
  title: string;
  /** Body line — at most `NOTIFICATION_BODY_MAX` chars. */
  body: string;
  priority: NotificationPriority;
  /** Always `"mock"` in Phase 9 — the type permits no other value. */
  channel: NotificationChannel;
}

// ── Checkpoint classification ───────────────────────────────────────────────

const ATTENTION_KINDS: ReadonlySet<NotificationKind> = new Set<NotificationKind>([
  "blocked",
  "approval-required",
]);

/** Human label for a kind — used in the notification title. */
const KIND_LABEL: Record<NotificationKind, string> = {
  "task-start": "Started",
  checkpoint: "Checkpoint",
  blocked: "Blocked",
  "approval-required": "Approval needed",
  completion: "Done",
};

/** A plain ASCII glyph per kind — keeps CLI output emoji-free. */
const KIND_GLYPH: Record<NotificationKind, string> = {
  "task-start": ">",
  checkpoint: "+",
  blocked: "!",
  "approval-required": "?",
  completion: "#",
};

/**
 * Map a `PulseEvent` to its notification kind, or `null` when the event is NOT
 * a notification checkpoint. This is the anti-spam rule: only the 5
 * checkpoints notify. `agent.message`, `file.touched`, `agent.started`,
 * `agent.handoff`, `phone.report.sent`, `memory.updated`, `test.started`,
 * `claude.execution.started`, and a non-HIGH `gitnexus.analysis` all return
 * `null` — they never produce a notification.
 */
export function checkpointKind(event: PulseEvent): NotificationKind | null {
  switch (event.type) {
    case "task.created":
      return "task-start";
    case "codex.plan.ready":
    case "test.passed":
      return "checkpoint";
    case "test.failed":
      return "blocked";
    case "gitnexus.analysis": {
      const risk = String(event.payload.risk ?? "").toLowerCase();
      return risk === "high" || risk === "critical" ? "blocked" : null;
    }
    case "human.approval.required":
      return "approval-required";
    case "task.completed":
      return "completion";
    default:
      return null;
  }
}

/** The priority of a notification kind — `attention` for blocked/approval. */
export function notificationPriority(kind: NotificationKind): NotificationPriority {
  return ATTENTION_KINDS.has(kind) ? "attention" : "normal";
}

/** Truncate to `max` chars, marking elision with an ellipsis. */
function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

// ── Derivation ──────────────────────────────────────────────────────────────

/**
 * Derive the notification records from an event log — one record per
 * checkpoint event, newest-first. Pure.
 *
 * PulseOS *describes* these notifications; it never sends them. Non-checkpoint
 * events produce nothing (the anti-spam rule). A retrospective
 * `phone.report.sent` event is itself a non-checkpoint — PulseOS does not
 * notify about a notification.
 */
export function deriveNotifications(events: PulseEvent[]): NotificationRecord[] {
  const records: NotificationRecord[] = [];
  for (const event of events) {
    const kind = checkpointKind(event);
    if (kind === null) continue;
    records.push({
      id: `ntf:${event.id}`,
      kind,
      taskId: event.task_id,
      sourceEventId: event.id,
      ts: event.ts,
      title: clip(`${KIND_GLYPH[kind]} ${KIND_LABEL[kind]}`, NOTIFICATION_TITLE_MAX),
      body: clip(event.summary, NOTIFICATION_BODY_MAX),
      priority: notificationPriority(kind),
      channel: "mock",
    });
  }
  return records.sort((a, b) => b.ts.localeCompare(a.ts));
}

/** Render one notification as a single bounded text line. */
export function formatNotificationLine(record: NotificationRecord): string {
  const tag = record.priority === "attention" ? "[!]" : "[ ]";
  return clip(
    `${tag} ${record.title} — ${record.taskId}: ${record.body}`,
    NOTIFICATION_LINE_MAX,
  );
}

// ── The mock notifier (dry-run only) ────────────────────────────────────────

/**
 * What the mock notifier returns for a dry run. `transmitted` is the literal
 * `false`: the type makes "this was actually sent" unrepresentable in Phase 9.
 */
export interface NotificationDelivery {
  record: NotificationRecord;
  /** Always `false` — Phase 9 transmits nothing. */
  transmitted: false;
  /** The exact text a real notifier WOULD send. */
  renderedText: string;
  /** An honest one-liner. */
  note: string;
}

/**
 * A notifier adapter. Phase 9 defines ONLY a dry-run surface: there is no
 * `send` method on this interface. A real outbound notifier is Parth-gated and
 * would require a deliberate, separately-reviewed interface change — not just
 * a new implementation of this contract.
 */
export interface Notifier {
  readonly channel: NotificationChannel;
  dryRun(record: NotificationRecord): NotificationDelivery;
}

/**
 * The mock notifier — renders the notification text and transmits nothing. It
 * holds no network code, no OpenClaw client, and no secrets; "cannot send" is
 * a structural fact, not a disabled flag.
 */
export const mockNotifier: Notifier = {
  channel: "mock",
  dryRun(record: NotificationRecord): NotificationDelivery {
    return {
      record,
      transmitted: false,
      renderedText: formatNotificationLine(record),
      note: "dry-run — mock notifier rendered this summary; nothing was sent",
    };
  },
};

// ── Readiness ───────────────────────────────────────────────────────────────

/** One gate that must clear before a real outbound send is even considered. */
export interface NotificationGate {
  label: string;
  met: boolean;
  note: string;
}

/** The notification layer's honest readiness posture. */
export interface NotificationReadiness {
  channel: NotificationChannel;
  /** Always `false` in Phase 9. */
  sendEnabled: false;
  /** Always `false` — PulseOS never receives commands or replies. */
  inboundEnabled: false;
  summary: string;
  /** The gates — ALL must clear before a real outbound send is considered. */
  gates: NotificationGate[];
}

/**
 * The honest Phase 9 readiness. Live send is deliberately blocked: the gates
 * are unmet by design, starting with Parth approval. This is static — Phase 9
 * has no probe that could flip a gate to `met`, and no code path that acts on
 * it. It exists so the Observer can state the posture plainly.
 */
export const NOTIFICATION_READINESS: NotificationReadiness = {
  channel: "mock",
  sendEnabled: false,
  inboundEnabled: false,
  summary:
    "Notification-only (Phase 9). Channel: mock dry-run — nothing is transmitted. " +
    "Inbound: none — PulseOS never receives commands or replies. Live outbound " +
    "send is Parth-gated and needs a fresh Codex review.",
  gates: [
    {
      label: "Parth approval for live outbound send",
      met: false,
      note: "Phase 9 ships notification-only; live send is a separate, explicit grant",
    },
    {
      label: "Fresh Codex review of the live-send plan",
      met: false,
      note: "required before any real outbound integration",
    },
    {
      label: "Hermes (OpenClaw) Full Disk Access for Messages.app",
      met: false,
      note: "the iMessage provider crash-loops without it (07-phone-reporting.md)",
    },
    {
      label: "Hermes (OpenClaw) global-agent dependency present",
      met: false,
      note: "missing from the bundled dist/ — the gateway needs the workaround",
    },
    {
      label: "Canonical Hermes (OpenClaw) beta install confirmed",
      met: false,
      note: "the stale global 2026.2.3-1 is not the canonical clone",
    },
    {
      label: "iMessage channel verified healthy",
      met: false,
      note: "`openclaw channels status` must show iMessage online",
    },
    {
      label: "Outbound scope granted (operator.read is read-only)",
      met: false,
      note: "outbound send is a separate scope from status read",
    },
  ],
};

// ── Record validation (the outbound-only guard) ─────────────────────────────

/**
 * Keys a notification record must NEVER carry — they would turn an outbound
 * summary into an inbound command or an authority grant. This mirrors the
 * spirit of `schema.ts` `FORBIDDEN_PAYLOAD_KEYS`, applied to the notification
 * model: a notification describes a checkpoint; it never instructs, receives,
 * or authorizes.
 */
export const FORBIDDEN_NOTIFICATION_KEYS = [
  "reply",
  "replyto",
  "reply_to",
  "respondto",
  "respond_to",
  "command",
  "cmd",
  "inbound",
  "incoming",
  "action",
  "exec",
  "run",
  "shell",
  "approve",
  "approved",
  "authorize",
  "callback",
  "webhook",
  "recipient",
  "phone",
  "number",
  "token",
  "secret",
] as const;

const FORBIDDEN_NOTIFICATION_KEY_SET: ReadonlySet<string> = new Set(
  FORBIDDEN_NOTIFICATION_KEYS,
);

export type NotificationValidation =
  | { valid: true; record: NotificationRecord }
  | { valid: false; errors: string[] };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate a notification record: a shape check plus the outbound-only guard.
 * A record that carries any forbidden inbound/imperative/secret key is
 * rejected — even if it otherwise looks well-formed. Collects every problem so
 * a caller can show a precise reason.
 */
export function validateNotificationRecord(raw: unknown): NotificationValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["notification is not an object"] };
  }

  // Outbound-only guard first — applies to ANY key, known or extra.
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_NOTIFICATION_KEY_SET.has(key.toLowerCase())) {
      errors.push(
        `${key}: inbound/imperative/secret key forbidden — a notification describes, never instructs or receives`,
      );
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.kind !== "string" || !NOTIFICATION_KINDS.includes(raw.kind as NotificationKind)) {
    errors.push("kind: missing or not one of the 5 notification kinds");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or not a non-empty string");
  }
  if (typeof raw.sourceEventId !== "string" || raw.sourceEventId.length === 0) {
    errors.push("sourceEventId: missing or not a non-empty string");
  }
  if (typeof raw.ts !== "string" || Number.isNaN(Date.parse(raw.ts as string))) {
    errors.push("ts: missing or not an ISO-8601 timestamp");
  }
  if (typeof raw.title !== "string" || raw.title.length === 0) {
    errors.push("title: missing or empty");
  } else if ((raw.title as string).length > NOTIFICATION_TITLE_MAX) {
    errors.push(`title: longer than ${NOTIFICATION_TITLE_MAX} chars`);
  }
  if (typeof raw.body !== "string" || raw.body.length === 0) {
    errors.push("body: missing or empty");
  } else if ((raw.body as string).length > NOTIFICATION_BODY_MAX) {
    errors.push(`body: longer than ${NOTIFICATION_BODY_MAX} chars`);
  }
  if (raw.priority !== "attention" && raw.priority !== "normal") {
    errors.push("priority: not attention/normal");
  }
  if (raw.channel !== "mock") {
    errors.push('channel: must be "mock" — Phase 9 has no other channel');
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, record: raw as unknown as NotificationRecord };
}
