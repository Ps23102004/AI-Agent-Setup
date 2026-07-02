/**
 * pulse-notify — PulseOS Phase 9: the dry-run notification command.
 *
 * Reads the local event log (or the curated fixture), derives the workflow
 * notification checkpoints, and PRINTS the notification summaries PulseOS
 * *would* send. It sends NOTHING.
 *
 * It is invoked MANUALLY by the operator. It does exactly one thing — read and
 * print. It must NEVER:
 *   - send a notification, open a network connection, or call Hermes (OpenClaw);
 *   - receive a command, parse a reply, or accept inbound input;
 *   - run a shell command, spawn a subprocess, or write any file.
 * PulseOS itself never calls this — only the operator does.
 *
 * The notification logic here MIRRORS lib/pulse/notify.ts. The parity test
 * (pulse-notify.test.ts) runs both over the fixture and fails CI on drift.
 *
 * Usage:  node scripts/pulse-notify.mjs            # dry-run over the event log
 *         node scripts/pulse-notify.mjs --help
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

/** Local runtime event log (git-ignored) and the curated fixture fallback. */
export const LOCAL_LOG_PATH = resolve(HERE, "..", ".pulseos", "events.jsonl");
export const FIXTURE_LOG_PATH = resolve(HERE, "..", "lib", "pulse", "fixtures", "events.jsonl");

/** The 5 notification kinds — mirrors NOTIFICATION_KINDS in lib/pulse/notify.ts. */
export const NOTIFICATION_KINDS = [
  "task-start",
  "checkpoint",
  "blocked",
  "approval-required",
  "completion",
];

/** Bounds — mirror lib/pulse/notify.ts. */
export const NOTIFICATION_TITLE_MAX = 80;
export const NOTIFICATION_BODY_MAX = 240;
export const NOTIFICATION_LINE_MAX = 400;

const KIND_LABEL = {
  "task-start": "Started",
  checkpoint: "Checkpoint",
  blocked: "Blocked",
  "approval-required": "Approval needed",
  completion: "Done",
};

const KIND_GLYPH = {
  "task-start": ">",
  checkpoint: "+",
  blocked: "!",
  "approval-required": "?",
  completion: "#",
};

const ATTENTION_KINDS = new Set(["blocked", "approval-required"]);

/** Truncate to `max` chars with an ellipsis — mirrors notify.ts `clip`. */
function clip(text, max) {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Map a PulseEvent to its notification kind, or null when it is not a
 * checkpoint. MIRRORS `checkpointKind` in lib/pulse/notify.ts.
 */
export function checkpointKind(event) {
  switch (event.type) {
    case "task.created":
      return "task-start";
    case "codex.plan.ready":
    case "test.passed":
      return "checkpoint";
    case "test.failed":
      return "blocked";
    case "gitnexus.analysis": {
      const risk = String(event.payload?.risk ?? "").toLowerCase();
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

/** The priority of a kind — mirrors `notificationPriority` in notify.ts. */
export function notificationPriority(kind) {
  return ATTENTION_KINDS.has(kind) ? "attention" : "normal";
}

/**
 * Derive notification records from events, newest-first. MIRRORS
 * `deriveNotifications` in lib/pulse/notify.ts.
 */
export function deriveNotifications(events) {
  const records = [];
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
      body: clip(String(event.summary ?? ""), NOTIFICATION_BODY_MAX),
      priority: notificationPriority(kind),
      channel: "mock",
    });
  }
  return records.sort((a, b) => b.ts.localeCompare(a.ts));
}

/** Render one notification as a bounded single line — mirrors notify.ts. */
export function formatNotificationLine(record) {
  const tag = record.priority === "attention" ? "[!]" : "[ ]";
  return clip(
    `${tag} ${record.title} — ${record.taskId}: ${record.body}`,
    NOTIFICATION_LINE_MAX,
  );
}

// ── Phase 13 transport templates — MIRRORS lib/pulse/transport.ts ────────────

/** The 8 workflow message templates — mirrors TEMPLATE_KEYS in transport.ts. */
export const TEMPLATE_KEYS = [
  "task-started",
  "codex-planning",
  "claude-executing",
  "gitnexus-analyzed",
  "tests-passed",
  "tests-failed",
  "approval-needed",
  "task-completed",
];

/** The template catalogue — mirrors NOTIFICATION_TEMPLATES in transport.ts. */
export const NOTIFICATION_TEMPLATES = {
  "task-started": { key: "task-started", label: "Task started", kind: "task-start", glyph: ">", headline: "Task started" },
  "codex-planning": { key: "codex-planning", label: "Codex planning", kind: "checkpoint", glyph: "+", headline: "Codex is planning" },
  "claude-executing": { key: "claude-executing", label: "Claude executing", kind: "checkpoint", glyph: "+", headline: "Claude is executing" },
  "gitnexus-analyzed": { key: "gitnexus-analyzed", label: "GitNexus analyzed", kind: "checkpoint", glyph: "+", headline: "GitNexus impact analyzed" },
  "tests-passed": { key: "tests-passed", label: "Tests passed", kind: "checkpoint", glyph: "+", headline: "Tests passed" },
  "tests-failed": { key: "tests-failed", label: "Tests failed", kind: "blocked", glyph: "!", headline: "Tests failed" },
  "approval-needed": { key: "approval-needed", label: "Approval needed", kind: "approval-required", glyph: "?", headline: "Approval needed" },
  "task-completed": { key: "task-completed", label: "Task completed", kind: "completion", glyph: "#", headline: "Task completed" },
};

/** Render a template into an outbound summary — mirrors `renderTemplate`. */
export function renderTemplate(key, ctx) {
  const template = NOTIFICATION_TEMPLATES[key];
  const kind = template.kind;
  return {
    templateKey: key,
    kind,
    priority: notificationPriority(kind),
    taskId: ctx.taskId,
    title: clip(`${template.glyph} ${template.headline}`, NOTIFICATION_TITLE_MAX),
    body: clip(ctx.detail && ctx.detail.length > 0 ? ctx.detail : template.headline, NOTIFICATION_BODY_MAX),
  };
}

/** Render one rendered notification as a bounded line — mirrors `formatRenderedLine`. */
export function formatRenderedLine(rendered) {
  const tag = rendered.priority === "attention" ? "[!]" : "[ ]";
  return clip(
    `${tag} ${rendered.title} — ${rendered.taskId}: ${rendered.body}`,
    NOTIFICATION_LINE_MAX,
  );
}

/**
 * Read and parse a JSONL event log. Read-only. Lines that do not parse are
 * skipped silently — this CLI only previews; it is not the validator.
 */
function readEvents(path) {
  const events = [];
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    try {
      const parsed = JSON.parse(line);
      if (parsed && typeof parsed.type === "string") events.push(parsed);
    } catch {
      // skip a malformed line — dry-run preview never executes anything
    }
  }
  return events;
}

// ── CLI ─────────────────────────────────────────────────────────────────────
if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(
      [
        "pulse-notify — PulseOS dry-run notification command (Phase 9 + 13)",
        "",
        "  node scripts/pulse-notify.mjs        derive + print the notifications",
        "                                       PulseOS WOULD send. Sends nothing.",
        "  node scripts/pulse-notify.mjs --templates",
        "                                       print the 8 Phase 13 transport",
        "                                       templates, dry-run rendered.",
        "",
        "Notification-only: no real send, no inbound commands. Transport: dry-run.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (process.argv.includes("--templates")) {
    console.log("── PulseOS transport templates (Phase 13) ────────────────────");
    console.log("transport: mock  ·  mode: dry-run  ·  inbound: none  ·  NOTHING IS SENT");
    console.log("");
    for (const key of TEMPLATE_KEYS) {
      const template = NOTIFICATION_TEMPLATES[key];
      const rendered = renderTemplate(key, { taskId: "task-demo", detail: template.headline });
      console.log(`  ${key.padEnd(18)} ${formatRenderedLine(rendered)}`);
    }
    console.log("");
    console.log(
      `${TEMPLATE_KEYS.length} templates, all dry-run. Live outbound send is ` +
        "Parth-gated — Phase 13 transmits nothing.",
    );
    process.exit(0);
  }

  const usingLocal = existsSync(LOCAL_LOG_PATH);
  const sourcePath = usingLocal ? LOCAL_LOG_PATH : FIXTURE_LOG_PATH;
  const sourceLabel = usingLocal ? "local event log" : "fixture";

  let notifications = [];
  try {
    notifications = deriveNotifications(readEvents(sourcePath));
  } catch (err) {
    console.error(`could not read ${sourceLabel}: ${err.message}`);
    process.exit(1);
  }

  console.log("── PulseOS notification dry-run ──────────────────────────────");
  console.log(`source: ${sourceLabel}  ·  channel: mock  ·  DRY RUN — NOTHING IS SENT`);
  console.log("");
  if (notifications.length === 0) {
    console.log("no checkpoints in the log — no notifications would be sent");
  } else {
    for (const n of notifications) {
      console.log(`  would send: ${formatNotificationLine(n)}`);
    }
    console.log("");
    console.log(
      `${notifications.length} notification(s) would be sent. ` +
        "Live send is Parth-gated — Phase 9 transmits nothing.",
    );
  }
  process.exit(0);
}
