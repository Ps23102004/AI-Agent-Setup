/**
 * PulseOS — Phase 24: council feedback-loop hardening (the pure half).
 *
 * Phase 14 gave PulseOS the `LocalModelFeedback` shape — a record of what a
 * weak/local model got wrong on a council run. Phase 24 HARDENS it into an
 * append-only **advisory evidence log**: a feedback record is tied to its
 * `CouncilRun`, carries a citation, is screened for secrets, and is guarded
 * against ever carrying an imperative, dispatch, retry, approval, or action
 * key. It is searchable and indexable into Phase 22 memory — but it instructs
 * nothing.
 *
 * The one rule — by construction, not by configuration:
 *
 *   - **Feedback cannot retry.** `retryRecommended` is a boolean NOTE. Nothing
 *     in PulseOS acts on it: recording feedback never re-invokes a model, never
 *     queues work, never creates an `ApprovalIntent`, never changes the routing
 *     matrix. A retry is a separate, deliberate, human-initiated council run.
 *   - **Feedback cannot act.** The forbidden-key guard rejects `execute`,
 *     `retry`, `retryNow`, `dispatch`, `approval`, `action`, `command`, … — a
 *     feedback record describes a deliberation; it never instructs one. This
 *     module imports nothing from `actions`, `approvals`, `action-gateway`, or
 *     `council-runtime`: feedback can never become an approval or an action.
 *   - **Feedback carries no secret.** `looksLikeSecret` screens every text
 *     field; `buildFeedbackRecord` redacts on the way in and
 *     `validateFeedbackRecord` rejects a record that still carries a secret.
 *   - **Feedback cannot finalize a run.** A feedback record is a SEPARATE log
 *     line; it is never a `CouncilRun` field. `validateCouncilRun` still owns
 *     the Claude + Codex finalization gate.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-24-27.md (Codex boundary —
 * "harden LocalModelFeedback as append-only advisory evidence; feedback cannot
 * retry; no feedback-to-approval or feedback-to-action path").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import {
  COUNCIL_TASK_KINDS,
  LOCAL_RAILS,
  WEAKNESS_KINDS,
  isLocalRail,
  type LocalModelFeedback,
  type WeaknessKind,
} from "./council";

// ── The feedback log ────────────────────────────────────────────────────────

/** The git-ignored append-only feedback log filename (under `.pulseos/`). */
export const FEEDBACK_LOG_FILE = "feedback-log.jsonl";

/** The exact set of allowed `LocalModelFeedback` keys — anything else is rejected. */
export const FEEDBACK_RECORD_KEYS = [
  "id",
  "runId",
  "rail",
  "taskKind",
  "promptSummary",
  "responseSummary",
  "reviewer",
  "weaknesses",
  "detail",
  "betterPattern",
  "retryRecommended",
  "reviewNotes",
  "createdAt",
] as const;

/**
 * Keys a feedback record must NEVER carry. A SUPERSET of the council
 * forbidden-key guard: beyond the imperative/dispatch/authority/secret keys, it
 * also rejects `execute`, `retry`, `retrynow`, `retry_now`, `approval`,
 * `action`, and every inbound shape. A feedback record is advisory evidence —
 * it can never carry a key that turns it into an instruction, a retry trigger,
 * an approval, or an action. Comparison is case-insensitive and EXACT (no
 * substring match), so `retryRecommended` — the one legitimate retry field —
 * is never caught.
 */
export const FORBIDDEN_FEEDBACK_KEYS = [
  "command",
  "cmd",
  "exec",
  "execute",
  "run",
  "retry",
  "retrynow",
  "retry_now",
  "rerun",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "invoke",
  "trigger",
  "callback",
  "webhook",
  "schedule",
  "loop",
  "daemon",
  "approve",
  "approved",
  "approval",
  "authorize",
  "grant",
  "action",
  "permission",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
  "reply",
  "replies",
  "inbound",
  "incoming",
] as const;

const FEEDBACK_RECORD_KEY_SET: ReadonlySet<string> = new Set(FEEDBACK_RECORD_KEYS);
const FORBIDDEN_FEEDBACK_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_FEEDBACK_KEYS);
const WEAKNESS_KIND_SET: ReadonlySet<string> = new Set(WEAKNESS_KINDS);
const TASK_KIND_SET: ReadonlySet<string> = new Set(COUNCIL_TASK_KINDS);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── The secrets guard ───────────────────────────────────────────────────────

/** Patterns that mark text as carrying a secret — mirrors `memory.ts`. */
const SECRET_SHAPES: RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/,
  /\bxai-[A-Za-z0-9]{16,}\b/,
  /\bAIza[A-Za-z0-9_-]{20,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)\s*[=:]\s*\S{8,}/,
];

/** Whether a string looks like it carries a secret. Pure. */
export function looksLikeSecret(text: string): boolean {
  return SECRET_SHAPES.some((re) => re.test(text));
}

/** Secret-shape redaction patterns — masks a match before it is recorded. */
const REDACTION_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\bsk-[A-Za-z0-9_-]{16,}\b/g, label: "[redacted:api-key]" },
  { re: /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/g, label: "[redacted:token]" },
  { re: /\bxai-[A-Za-z0-9]{16,}\b/g, label: "[redacted:api-key]" },
  { re: /\bAIza[A-Za-z0-9_-]{20,}\b/g, label: "[redacted:api-key]" },
  { re: /\bBearer\s+[A-Za-z0-9._-]{16,}\b/gi, label: "Bearer [redacted:token]" },
  {
    re: /\b([A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL))\s*[=:]\s*\S+/g,
    label: "$1=[redacted]",
  },
];

/** Mask anything that looks like a secret. Pure — never parses. */
export function redactSecrets(text: string): string {
  let out = text;
  for (const { re, label } of REDACTION_PATTERNS) out = out.replace(re, label);
  return out;
}

/** A short, redacted, single-line summary — feedback text fields are bounded. */
export function clipFeedbackText(text: string, max = 280): string {
  const oneLine = redactSecrets(String(text)).replace(/\s+/g, " ").trim();
  return oneLine.length <= max ? oneLine : `${oneLine.slice(0, max - 1)}…`;
}

// ── Building a feedback record ──────────────────────────────────────────────

/** The fields a reviewer supplies to capture feedback — the CLI input shape. */
export interface FeedbackInput {
  /** The `CouncilRun` this feedback is about. */
  runId: string;
  /** A local rail — qwen / deepseek / gemma / gptoss. */
  rail: string;
  /** The council task kind. */
  taskKind: string;
  /** A short summary of the prompt the local model was given. */
  promptSummary: string;
  /** A short summary of what the local model produced. */
  responseSummary: string;
  /** The reviewing rail — claude or codex. */
  reviewer: string;
  /** The weakness categories that applied. */
  weaknesses: string[];
  /** What was wrong / missing / hallucinated / weak — advisory detail. */
  detail: string;
  /** A better pattern to try next time — advisory text. */
  betterPattern: string;
  /** Whether a retry is worth it — ADVISORY ONLY; nothing acts on this. */
  retryRecommended: boolean;
  /** Free-form reviewer notes. */
  reviewNotes: string;
}

/**
 * Build a `LocalModelFeedback` from a reviewer's input. Pure — `id` and
 * `createdAt` are passed in, not read from a clock, so it is fully testable.
 * Every text field is redacted on the way in: a secret cannot enter the log
 * even if a reviewer pastes one.
 */
export function buildFeedbackRecord(
  input: FeedbackInput,
  id: string,
  createdAt: string,
): LocalModelFeedback {
  return {
    id,
    runId: input.runId,
    rail: input.rail as LocalModelFeedback["rail"],
    taskKind: input.taskKind as LocalModelFeedback["taskKind"],
    promptSummary: clipFeedbackText(input.promptSummary),
    responseSummary: clipFeedbackText(input.responseSummary),
    reviewer: input.reviewer as LocalModelFeedback["reviewer"],
    weaknesses: [...input.weaknesses] as WeaknessKind[],
    detail: clipFeedbackText(input.detail),
    betterPattern: clipFeedbackText(input.betterPattern),
    retryRecommended: input.retryRecommended === true,
    reviewNotes: clipFeedbackText(input.reviewNotes),
    createdAt,
  };
}

// ── Validation ──────────────────────────────────────────────────────────────

export type FeedbackRecordValidation =
  | { valid: true; record: LocalModelFeedback }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a hardened `LocalModelFeedback`: the exact-key guard,
 * the **forbidden-key guard** (imperative / retry / dispatch / approval /
 * action / inbound / secret keys are all rejected), every field's shape, and
 * the **secrets guard** — a record whose text fields still look like they
 * carry a secret is rejected. A record that fails any check is not recorded;
 * the dashboard never displays an unvalidated feedback record.
 */
export function validateFeedbackRecord(raw: unknown): FeedbackRecordValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["feedback record is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_FEEDBACK_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/retry/dispatch/approval/action/inbound/secret key forbidden — a feedback record is advisory evidence, never an instruction`,
      );
    } else if (!FEEDBACK_RECORD_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 13 LocalModelFeedback fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.runId !== "string" || raw.runId.length === 0) {
    errors.push("runId: missing or not a non-empty string — feedback must cite its council run");
  }
  if (typeof raw.rail !== "string" || !isLocalRail(raw.rail)) {
    errors.push("rail: not a local rail (qwen/deepseek/gemma/gptoss)");
  }
  if (typeof raw.taskKind !== "string" || !TASK_KIND_SET.has(raw.taskKind)) {
    errors.push("taskKind: not one of the 9 council task kinds");
  }
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0) {
    errors.push("promptSummary: missing or empty");
  }
  if (typeof raw.responseSummary !== "string" || raw.responseSummary.length === 0) {
    errors.push("responseSummary: missing or empty");
  }
  if (raw.reviewer !== "claude" && raw.reviewer !== "codex") {
    errors.push("reviewer: must be claude or codex");
  }
  if (!Array.isArray(raw.weaknesses) || raw.weaknesses.length === 0) {
    errors.push("weaknesses: missing or empty — at least one category is required");
  } else {
    for (const w of raw.weaknesses) {
      if (typeof w !== "string" || !WEAKNESS_KIND_SET.has(w)) {
        errors.push(`weaknesses: '${String(w)}' is not a known weakness kind`);
      }
    }
  }
  if (typeof raw.detail !== "string" || raw.detail.length === 0) {
    errors.push("detail: missing or empty");
  }
  if (typeof raw.betterPattern !== "string") {
    errors.push("betterPattern: missing (use an empty string when none)");
  }
  if (typeof raw.retryRecommended !== "boolean") {
    errors.push("retryRecommended: must be a boolean flag — advisory only, nothing acts on it");
  }
  if (typeof raw.reviewNotes !== "string") {
    errors.push("reviewNotes: missing (use an empty string when none)");
  }
  if (typeof raw.createdAt !== "string" || Number.isNaN(Date.parse(raw.createdAt as string))) {
    errors.push("createdAt: missing or not an ISO-8601 timestamp");
  }

  // The secrets guard — a feedback record never carries a secret, even if a
  // reviewer hand-edited a log line past `buildFeedbackRecord`'s redaction.
  for (const field of ["promptSummary", "responseSummary", "detail", "betterPattern", "reviewNotes"]) {
    const v = (raw as Record<string, unknown>)[field];
    if (typeof v === "string" && looksLikeSecret(v)) {
      errors.push(`${field}: looks like it carries a secret — feedback is rejected`);
    }
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, record: raw as unknown as LocalModelFeedback };
}

/**
 * Parse the JSONL feedback log (`.pulseos/feedback-log.jsonl`). Read-only and
 * lenient — a line that does not parse, or that fails `validateFeedbackRecord`
 * (including the forbidden-key and secrets guards), is skipped. Pure.
 */
export function parseFeedbackLog(text: string): LocalModelFeedback[] {
  const out: LocalModelFeedback[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateFeedbackRecord(parsed);
    if (v.valid) out.push(v.record);
  }
  return out;
}

// ── Summary ─────────────────────────────────────────────────────────────────

/** Counts of a feedback log — per rail, per weakness, and the retry tally. */
export interface FeedbackSummary {
  total: number;
  /** Records per local rail. */
  byRail: Record<string, number>;
  /** Records flagging each weakness category (a record may flag several). */
  byWeakness: Record<WeaknessKind, number>;
  /** How many records carry `retryRecommended: true` — advisory tally only. */
  retryRecommended: number;
  /** Records caught by each reviewer. */
  byReviewer: { claude: number; codex: number };
}

/** Summarize a feedback log. Pure — counts only; it triggers nothing. */
export function summarizeFeedback(records: LocalModelFeedback[]): FeedbackSummary {
  const byRail: Record<string, number> = {};
  for (const rail of LOCAL_RAILS) byRail[rail] = 0;
  const byWeakness: Record<WeaknessKind, number> = {
    wrong: 0,
    "missing-context": 0,
    hallucination: 0,
    "weak-pattern": 0,
  };
  const byReviewer = { claude: 0, codex: 0 };
  let retryRecommended = 0;

  for (const r of records) {
    if (r.rail in byRail) byRail[r.rail]++;
    for (const w of r.weaknesses) byWeakness[w]++;
    if (r.retryRecommended) retryRecommended++;
    if (r.reviewer === "claude") byReviewer.claude++;
    else if (r.reviewer === "codex") byReviewer.codex++;
  }

  return { total: records.length, byRail, byWeakness, retryRecommended, byReviewer };
}

// ── Search ──────────────────────────────────────────────────────────────────

const STOP_WORDS: ReadonlySet<string> = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "it", "for", "on", "with", "as", "by", "at",
]);

/** Tokenize text into lowercase content words. Pure. */
function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

/** The full searchable text of a feedback record. Pure. */
export function feedbackSearchText(r: LocalModelFeedback): string {
  return [
    r.rail,
    r.taskKind,
    r.weaknesses.join(" "),
    r.promptSummary,
    r.responseSummary,
    r.detail,
    r.betterPattern,
    r.reviewNotes,
  ].join(" ");
}

/** One ranked feedback search result. */
export interface FeedbackHit {
  record: LocalModelFeedback;
  /** Keyword-overlap score in [0, 1] — the fraction of query words matched. */
  score: number;
}

/**
 * Search a feedback log by keyword overlap — the fraction of the query's
 * content words present in a record's searchable text. Returns the top `topK`
 * hits, score-descending. Advisory: a search result is cited context, never an
 * instruction. Pure.
 */
export function searchFeedback(
  query: string,
  records: LocalModelFeedback[],
  topK: number,
): FeedbackHit[] {
  const q = tokenize(query);
  if (q.length === 0) return [];
  const hits: FeedbackHit[] = records.map((record) => {
    const textTokens = new Set(tokenize(feedbackSearchText(record)));
    const matched = q.filter((t) => textTokens.has(t)).length;
    return { record, score: matched / q.length };
  });
  return hits
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, topK));
}

// ── Memory bridge (Phase 22) ────────────────────────────────────────────────

/**
 * Render a feedback record into a single searchable line for the Phase 22
 * memory index. The text is already redacted (it came through
 * `buildFeedbackRecord`); the memory indexer screens it again. Pure.
 */
export function feedbackToMemoryText(r: LocalModelFeedback): string {
  return (
    `${r.rail} on a ${r.taskKind} council run (${r.runId}) — ` +
    `weaknesses: ${r.weaknesses.join(", ")}. ` +
    `Issue: ${r.detail} ` +
    `Better pattern: ${r.betterPattern || "(none recorded)"}. ` +
    `Retry recommended: ${r.retryRecommended ? "yes" : "no"} (advisory). ` +
    `Reviewer: ${r.reviewer}.`
  );
}

/** The Phase 22 memory citation for a feedback record. Pure. */
export function feedbackMemoryRef(r: LocalModelFeedback): string {
  return `${FEEDBACK_LOG_FILE}#${r.id}`;
}

/** A one-line, human-readable summary of a feedback record. Pure. */
export function summarizeFeedbackRecord(r: LocalModelFeedback): string {
  return (
    `${r.rail} · ${r.taskKind} · ${r.weaknesses.join("/")} · ` +
    `retry:${r.retryRecommended ? "yes" : "no"} · by ${r.reviewer}`
  );
}
