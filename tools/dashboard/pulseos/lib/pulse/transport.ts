/**
 * PulseOS — Phase 13: the notification transport layer.
 *
 * Phase 9 (`notify.ts`) gave PulseOS a notification-ONLY *model* — a
 * `NotificationRecord` and a mock notifier with a `dryRun` surface. Phase 13
 * adds the *transport* abstraction around it: a named delivery channel, a
 * catalogue of 8 workflow message templates, and an honest readiness verdict
 * for whether a real outbound channel could ever be wired in.
 *
 * It stays notification-ONLY and send-DISABLED, by construction:
 *
 *   - `TransportMode` has exactly ONE value — `"dry-run"`. "live" is not a
 *     representable mode; a live transport cannot be constructed.
 *   - A `NotificationTransport` exposes `deliver()` only. There is NO `send`,
 *     `transmit`, `post`, or `dispatch` method anywhere in this module.
 *   - `TransportDelivery.delivered` is the literal `false` — "this reached a
 *     phone" is unrepresentable in Phase 13.
 *   - There is NO inbound path: no reply field, no command field, no parser,
 *     no callback, no webhook. A transport carries an outbound summary; it
 *     never receives.
 *   - The readiness evaluator is PURE — it reports gates; it never flips a
 *     transport to live and there is no code path that acts on it.
 *
 * Real outbound phone/iMessage/OpenClaw send stays Parth-gated and needs a
 * fresh Codex review (docs/ai-os/pulseos/20-phase-9-notification-only.md,
 * docs/ai-os/pulseos/27-phase-13-notification-transport.md).
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import {
  FORBIDDEN_NOTIFICATION_KEYS,
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_LINE_MAX,
  NOTIFICATION_TITLE_MAX,
  notificationPriority,
  type NotificationKind,
  type NotificationPriority,
} from "./notify";

// ── Transport mode ──────────────────────────────────────────────────────────

/**
 * A transport's delivery mode. Phase 13 has exactly one — `"dry-run"`. There
 * is no `"live"` value: a live transport is not representable, so it cannot be
 * constructed by mistake. Enabling live send is a deliberate, separately-
 * reviewed type change, not a config flag.
 */
export type TransportMode = "dry-run";

// ── Message templates ───────────────────────────────────────────────────────

/**
 * The 8 workflow message templates — one per checkpoint a human may want to
 * see. A template is a *named text shape*: it renders an outbound summary. It
 * is not a trigger, a command, or a schedule.
 */
export const TEMPLATE_KEYS = [
  "task-started",
  "codex-planning",
  "claude-executing",
  "gitnexus-analyzed",
  "tests-passed",
  "tests-failed",
  "approval-needed",
  "task-completed",
] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];

/**
 * One message template. `kind` reuses the Phase 9 `NotificationKind` so a
 * rendered template carries the same priority semantics as a derived
 * `NotificationRecord`. `glyph` keeps CLI output emoji-free.
 */
export interface NotificationTemplate {
  key: TemplateKey;
  /** Human label shown in the dashboard catalogue. */
  label: string;
  /** The Phase 9 notification kind — drives priority. */
  kind: NotificationKind;
  /** Plain ASCII glyph for the rendered title. */
  glyph: string;
  /** The headline text (before the optional detail). */
  headline: string;
}

/** The template catalogue — 8 entries, keyed by `TemplateKey`. */
export const NOTIFICATION_TEMPLATES: Record<TemplateKey, NotificationTemplate> = {
  "task-started": {
    key: "task-started",
    label: "Task started",
    kind: "task-start",
    glyph: ">",
    headline: "Task started",
  },
  "codex-planning": {
    key: "codex-planning",
    label: "Codex planning",
    kind: "checkpoint",
    glyph: "+",
    headline: "Codex is planning",
  },
  "claude-executing": {
    key: "claude-executing",
    label: "Claude executing",
    kind: "checkpoint",
    glyph: "+",
    headline: "Claude is executing",
  },
  "gitnexus-analyzed": {
    key: "gitnexus-analyzed",
    label: "GitNexus analyzed",
    kind: "checkpoint",
    glyph: "+",
    headline: "GitNexus impact analyzed",
  },
  "tests-passed": {
    key: "tests-passed",
    label: "Tests passed",
    kind: "checkpoint",
    glyph: "+",
    headline: "Tests passed",
  },
  "tests-failed": {
    key: "tests-failed",
    label: "Tests failed",
    kind: "blocked",
    glyph: "!",
    headline: "Tests failed",
  },
  "approval-needed": {
    key: "approval-needed",
    label: "Approval needed",
    kind: "approval-required",
    glyph: "?",
    headline: "Approval needed",
  },
  "task-completed": {
    key: "task-completed",
    label: "Task completed",
    kind: "completion",
    glyph: "#",
    headline: "Task completed",
  },
} as const;

/** Truncate to `max` chars, marking elision with an ellipsis. */
function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/** Context a template renders against — a task id and an honest detail line. */
export interface TemplateContext {
  taskId: string;
  /** A short description of what happened — never an instruction. */
  detail: string;
}

/**
 * A template rendered into an outbound summary. It is a SEPARATE shape from
 * `NotificationRecord` and from `PulseEvent`: it carries no `seq`, no event
 * `type`, no free-form `payload`, and no inbound/imperative field. It
 * describes a checkpoint; it never instructs and never receives.
 */
export interface RenderedNotification {
  templateKey: TemplateKey;
  kind: NotificationKind;
  priority: NotificationPriority;
  taskId: string;
  title: string;
  body: string;
}

/**
 * Render a template into an outbound summary. Pure — bounded title/body, no
 * I/O. The `detail` is treated as plain text: it is clipped, never parsed and
 * never executed.
 */
export function renderTemplate(key: TemplateKey, ctx: TemplateContext): RenderedNotification {
  const template = NOTIFICATION_TEMPLATES[key];
  const kind = template.kind;
  return {
    templateKey: key,
    kind,
    priority: notificationPriority(kind),
    taskId: ctx.taskId,
    title: clip(`${template.glyph} ${template.headline}`, NOTIFICATION_TITLE_MAX),
    body: clip(ctx.detail.length > 0 ? ctx.detail : template.headline, NOTIFICATION_BODY_MAX),
  };
}

/** Render one rendered notification as a single bounded text line. */
export function formatRenderedLine(rendered: RenderedNotification): string {
  const tag = rendered.priority === "attention" ? "[!]" : "[ ]";
  return clip(
    `${tag} ${rendered.title} — ${rendered.taskId}: ${rendered.body}`,
    NOTIFICATION_LINE_MAX,
  );
}

// ── The transport abstraction ───────────────────────────────────────────────

/** The outcome of a transport `deliver()` — a dry run, always. */
export interface TransportDelivery {
  /** The transport's name (e.g. `"mock"`). */
  transport: string;
  /** Always `"dry-run"` — Phase 13 has no other mode. */
  mode: TransportMode;
  /** Always `false` — Phase 13 transmits nothing. */
  delivered: false;
  /** The exact text a real transport WOULD send. */
  renderedText: string;
  /** An honest one-liner. */
  note: string;
}

/**
 * A notification transport. Phase 13 defines ONLY a `deliver()` surface — a
 * dry run that renders text and transmits nothing. There is no `send`,
 * `transmit`, or `dispatch` method on this interface. A real outbound
 * transport is Parth-gated and would require a deliberate, separately-reviewed
 * interface change — not just a new implementation of this contract.
 */
export interface NotificationTransport {
  readonly name: string;
  readonly mode: TransportMode;
  deliver(rendered: RenderedNotification): TransportDelivery;
}

/**
 * The dry-run transport — the default and only working transport. It renders
 * the notification text and transmits nothing. It holds no network code, no
 * OpenClaw client, and no secrets; "cannot send" is a structural fact, not a
 * disabled flag.
 */
export const dryRunTransport: NotificationTransport = {
  name: "mock",
  mode: "dry-run",
  deliver(rendered: RenderedNotification): TransportDelivery {
    return {
      transport: "mock",
      mode: "dry-run",
      delivered: false,
      renderedText: formatRenderedLine(rendered),
      note: "dry-run — the mock transport rendered this summary; nothing was sent",
    };
  },
};

/** The default transport PulseOS uses — always the dry-run transport. */
export const DEFAULT_TRANSPORT: NotificationTransport = dryRunTransport;

// ── OpenClaw readiness detection ────────────────────────────────────────────

/**
 * Read-only facts a probe can supply about the local OpenClaw install. Every
 * field is an observation, never an instruction — the probe looks, it never
 * configures, installs, or sends.
 */
export interface OpenClawProbe {
  /** The `openclaw` CLI is on PATH. */
  cliPresent: boolean;
  /** `~/.openclaw/openclaw.json` exists. */
  configPresent: boolean;
  /** The detected CLI version string, if any. */
  version?: string;
  /** The install is the canonical beta clone, not the stale global build. */
  canonicalBuild: boolean;
  /** Messages.app Full Disk Access is confirmed for the iMessage provider. */
  fullDiskAccess: boolean;
  /** The gateway answered a read-only loopback probe. */
  gatewayReachable: boolean;
  /** `openclaw channels status` shows the iMessage channel online. */
  imessageHealthy: boolean;
}

/** One gate that must clear before a real outbound transport is considered. */
export interface TransportGate {
  label: string;
  met: boolean;
  note: string;
}

/** The transport layer's honest readiness posture. */
export interface TransportReadiness {
  /** The working mode — always `"dry-run"`. */
  mode: TransportMode;
  /**
   * Whether a real outbound transport COULD be wired. Always `false` in Phase
   * 13: two gates (Parth approval, fresh Codex review) are human decisions, not
   * probe facts, so this can never be `true` from a probe alone.
   */
  realSendAvailable: false;
  /** Always `false` — PulseOS never receives commands or replies. */
  inboundEnabled: false;
  summary: string;
  /** Every gate that must clear before a real outbound transport is considered. */
  gates: TransportGate[];
}

/**
 * Evaluate transport readiness from a probe. Pure: it reports gates; it never
 * enables a transport. The first two gates — Parth approval and a fresh Codex
 * review — are deliberately NOT probe-driven: they are human decisions, so
 * `realSendAvailable` is structurally `false` regardless of the probe.
 */
export function evaluateTransportReadiness(probe: OpenClawProbe): TransportReadiness {
  const gates: TransportGate[] = [
    {
      label: "Parth approval for live outbound send",
      met: false,
      note: "Phase 13 ships notification-only; live send is a separate, explicit grant",
    },
    {
      label: "Fresh Codex review of the live-send plan",
      met: false,
      note: "required before any real outbound transport is wired",
    },
    {
      label: "Hermes (OpenClaw) CLI present",
      met: probe.cliPresent,
      note: probe.cliPresent ? "the `openclaw` CLI is on PATH" : "the `openclaw` CLI was not found",
    },
    {
      label: "Hermes (OpenClaw) config present",
      met: probe.configPresent,
      note: probe.configPresent
        ? "~/.openclaw/openclaw.json exists"
        : "~/.openclaw/openclaw.json is missing",
    },
    {
      label: "Canonical Hermes (OpenClaw) beta install confirmed",
      met: probe.canonicalBuild,
      note: probe.canonicalBuild
        ? "canonical beta clone confirmed"
        : `the stale global build${probe.version ? ` (${probe.version})` : ""} is not the canonical clone`,
    },
    {
      label: "Hermes (OpenClaw) Full Disk Access for Messages.app",
      met: probe.fullDiskAccess,
      note: probe.fullDiskAccess
        ? "Messages.app Full Disk Access confirmed"
        : "the iMessage provider crash-loops without it (07-phone-reporting.md)",
    },
    {
      label: "Gateway reachable on loopback",
      met: probe.gatewayReachable,
      note: probe.gatewayReachable
        ? "the gateway answered a read-only loopback probe"
        : "the gateway did not answer a read-only loopback probe",
    },
    {
      label: "iMessage channel verified healthy",
      met: probe.imessageHealthy,
      note: probe.imessageHealthy
        ? "`openclaw channels status` shows iMessage online"
        : "`openclaw channels status` must show iMessage online",
    },
  ];

  const blocking = gates.filter((g) => !g.met).length;

  return {
    mode: "dry-run",
    realSendAvailable: false,
    inboundEnabled: false,
    summary:
      `Notification transport: dry-run (Phase 13). Channel: mock — nothing is ` +
      `transmitted. Inbound: none — PulseOS never receives commands or replies. ` +
      `${blocking} of ${gates.length} gates are unmet; live outbound send stays ` +
      `Parth-gated and needs a fresh Codex review.`,
    gates,
  };
}

/**
 * The audited Phase 13 probe — the honest local facts at build time
 * (2026-05-18). The `openclaw` CLI and config exist, but the global build is
 * the stale `2026.2.3-1` (not the canonical clone), Full Disk Access is
 * unconfirmed, the gateway is not probed by Phase 13, and the iMessage channel
 * is unverified. This is static — Phase 13 has no live probe that flips a gate.
 */
export const AUDITED_OPENCLAW_PROBE: OpenClawProbe = {
  cliPresent: true,
  configPresent: true,
  version: "2026.2.3-1",
  canonicalBuild: false,
  fullDiskAccess: false,
  gatewayReachable: false,
  imessageHealthy: false,
};

/**
 * The honest Phase 13 transport readiness, derived from `AUDITED_OPENCLAW_PROBE`.
 * Live send is deliberately blocked — the gates are unmet by design, starting
 * with Parth approval. It exists so the Observer can state the posture plainly.
 */
export const TRANSPORT_READINESS: TransportReadiness =
  evaluateTransportReadiness(AUDITED_OPENCLAW_PROBE);

// ── Rendered-notification validation (the outbound-only guard) ───────────────

export type RenderedValidation =
  | { valid: true; rendered: RenderedNotification }
  | { valid: false; errors: string[] };

const FORBIDDEN_NOTIFICATION_KEY_SET: ReadonlySet<string> = new Set(
  FORBIDDEN_NOTIFICATION_KEYS,
);
const TEMPLATE_KEY_SET: ReadonlySet<string> = new Set(TEMPLATE_KEYS);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate a rendered notification: a shape check plus the outbound-only
 * guard. A record carrying any forbidden inbound/imperative/secret key is
 * rejected — even if it otherwise looks well-formed. Mirrors the spirit of
 * `validateNotificationRecord` in `notify.ts`, applied to the transport model.
 */
export function validateRendered(raw: unknown): RenderedValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["rendered notification is not an object"] };
  }

  // Outbound-only guard first — applies to ANY key, known or extra.
  for (const key of Object.keys(raw)) {
    if (FORBIDDEN_NOTIFICATION_KEY_SET.has(key.toLowerCase())) {
      errors.push(
        `${key}: inbound/imperative/secret key forbidden — a transport carries an outbound summary, never an instruction`,
      );
    }
  }

  if (typeof raw.templateKey !== "string" || !TEMPLATE_KEY_SET.has(raw.templateKey)) {
    errors.push("templateKey: missing or not one of the 8 templates");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or not a non-empty string");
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

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, rendered: raw as unknown as RenderedNotification };
}
