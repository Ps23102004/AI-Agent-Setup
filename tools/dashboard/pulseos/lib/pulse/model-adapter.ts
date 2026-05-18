/**
 * PulseOS — Phase 15: the safe local-model invocation adapter.
 *
 * Phase 14 ended at a STOP LINE: "PulseOS calls no model." Phase 15 crosses it
 * — but only for **local Ollama models**, only through a **bounded adapter**,
 * and only from an **operator-invoked CLI** (`scripts/pulse-model.mjs`). The
 * PulseOS web app still calls no model: this module is pure, and the dashboard
 * only ever *displays* the append-only `ModelInvocation` records the CLI wrote.
 *
 * What a `ModelInvocation` is — by construction, not by configuration:
 *
 *   - An **append-only ADVISORY record** of one local-model call. `advisory` is
 *     the literal `true`: a model's output is never a verified fact, never an
 *     approval, never an instruction. It cannot become an `ApprovalIntent` or
 *     an `ActionRequest` — this module imports nothing from `approvals`,
 *     `actions`, or `action-gateway`.
 *   - **Bounded.** Every real call has a prompt budget (`PROMPT_CHARS_MAX` —
 *     tiny prompts only), an output cap (`OUTPUT_CHARS_MAX`), and a timeout
 *     (`TIMEOUT_MS_DEFAULT`/`TIMEOUT_MS_MAX`). `outputText` is redacted.
 *   - **Local-only.** The registry maps the 4 adapter rails to installed Ollama
 *     model ids. There is no web provider here — Tier-3 web rails stay gated.
 *
 * What this module is NOT, and cannot become here:
 *   - It performs no I/O. `fetch`, the timeout, and the append are in the CLI;
 *     this module is pure — prompt/output bounding, redaction, validation only.
 *   - It dispatches nothing. A `ModelInvocation` records a call that already
 *     happened; it never triggers one.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "bounded adapters with timeout, budget, redaction, and review metadata;
 * output is advisory only").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import type { CouncilEventType } from "./council";

// ── Adapter rails + bounds ──────────────────────────────────────────────────

/**
 * The 4 local-model rails this adapter may invoke — a SUBSET of the 13
 * `COUNCIL_RAILS`. `nomic` is excluded (it embeds, not generates — Phase 22);
 * the web rails (`chatgpt`/`gemini`/`grok`) are excluded — they stay gated.
 */
export const ADAPTER_RAILS = ["qwen", "deepseek", "gemma", "gptoss"] as const;
export type AdapterRail = (typeof ADAPTER_RAILS)[number];

/** Prompt budget — tiny prompts only. The CLI rejects anything longer. */
export const PROMPT_CHARS_MAX = 2000;
/** Output cap — a model response is truncated to this before it is recorded. */
export const OUTPUT_CHARS_MAX = 4000;
/** Default per-call timeout (ms). */
export const TIMEOUT_MS_DEFAULT = 60_000;
/** Hard ceiling on the per-call timeout (ms) — the CLI clamps to this. */
export const TIMEOUT_MS_MAX = 120_000;
/** Token cap handed to Ollama (`options.num_predict`) — defence in depth. */
export const NUM_PREDICT_CAP = 640;

/** One adapter rail's local-model specification. Metadata only — no handler. */
export interface ModelSpec {
  rail: AdapterRail;
  /** The Ollama model id passed to `POST /api/generate`. */
  ollamaModel: string;
  /** The rail's role in the council. */
  role: string;
  /** Default per-call timeout (ms) — heavier models get a longer default. */
  timeoutMs: number;
}

/**
 * The local-model registry — the only models the adapter may invoke. Each id
 * is an installed Ollama model verified by `ollama list` (2026-05-18). The
 * faster model in a family is the default (the adapter is for tiny prompts).
 */
export const MODEL_REGISTRY: Record<AdapterRail, ModelSpec> = {
  qwen: {
    rail: "qwen",
    ollamaModel: "qwen2.5-coder:14b",
    role: "Coding draft · refactors",
    timeoutMs: 60_000,
  },
  deepseek: {
    rail: "deepseek",
    ollamaModel: "deepseek-r1:14b",
    role: "Debugging · reasoning critic",
    timeoutMs: 90_000,
  },
  gemma: {
    rail: "gemma",
    ollamaModel: "gemma4:26b",
    role: "Summary · local synthesis",
    timeoutMs: 60_000,
  },
  gptoss: {
    rail: "gptoss",
    ollamaModel: "gpt-oss:20b",
    role: "Local reasoning · agent helper",
    timeoutMs: 75_000,
  },
};

const ADAPTER_RAIL_SET: ReadonlySet<string> = new Set(ADAPTER_RAILS);

/** Whether `rail` is one of the 4 adapter rails. */
export function isAdapterRail(rail: string): rail is AdapterRail {
  return ADAPTER_RAIL_SET.has(rail);
}

/** Resolve a rail name to its `ModelSpec`, or `null` when it is not a rail. */
export function resolveModel(rail: string): ModelSpec | null {
  return isAdapterRail(rail) ? MODEL_REGISTRY[rail] : null;
}

/** Clamp a requested timeout into `[1000, TIMEOUT_MS_MAX]`. */
export function clampTimeout(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return TIMEOUT_MS_DEFAULT;
  return Math.min(Math.max(Math.round(ms), 1_000), TIMEOUT_MS_MAX);
}

// ── Prompt + output bounding ────────────────────────────────────────────────

export type PromptCheck = { ok: true; prompt: string } | { ok: false; error: string };

/**
 * Check a prompt against the tiny-prompt budget. A prompt is rejected — never
 * silently truncated — when it is empty or exceeds `PROMPT_CHARS_MAX`: a
 * truncated prompt would change the meaning of the call.
 */
export function checkPrompt(prompt: unknown): PromptCheck {
  if (typeof prompt !== "string") return { ok: false, error: "prompt: not a string" };
  const trimmed = prompt.trim();
  if (trimmed.length === 0) return { ok: false, error: "prompt: empty" };
  if (trimmed.length > PROMPT_CHARS_MAX) {
    return {
      ok: false,
      error: `prompt: ${trimmed.length} chars exceeds the ${PROMPT_CHARS_MAX}-char tiny-prompt budget`,
    };
  }
  return { ok: true, prompt: trimmed };
}

/** Truncate model output to `OUTPUT_CHARS_MAX`, marking elision honestly. */
export function capOutput(text: string): string {
  if (text.length <= OUTPUT_CHARS_MAX) return text;
  return `${text.slice(0, OUTPUT_CHARS_MAX)}\n…[output capped at ${OUTPUT_CHARS_MAX} chars]`;
}

/**
 * Patterns that look like a secret. Conservative — it redacts obvious API-key
 * shapes, bearer tokens, and `NAME_KEY=value` / `NAME_TOKEN=value` pairs. It
 * never *parses* output; it only masks matches before the text is recorded.
 */
const SECRET_PATTERNS: { re: RegExp; label: string }[] = [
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

/** Mask anything that looks like a secret in `text`. Pure — never parses. */
export function redactSecrets(text: string): string {
  let out = text;
  for (const { re, label } of SECRET_PATTERNS) out = out.replace(re, label);
  return out;
}

/** Build a short, redacted prompt summary for the log (the raw prompt is not stored). */
export function summarizePrompt(prompt: string): string {
  const oneLine = redactSecrets(prompt).replace(/\s+/g, " ").trim();
  return oneLine.length <= 120 ? oneLine : `${oneLine.slice(0, 119)}…`;
}

// ── Invocation records ──────────────────────────────────────────────────────

/**
 * An invocation's outcome:
 *  - `completed` — the model answered within budget.
 *  - `timeout`   — the call hit the per-call timeout and was aborted.
 *  - `error`     — Ollama was unreachable or returned an error.
 *  - `rejected`  — the request failed a guard (bad rail, oversize prompt).
 *  - `dry-run`   — `--dry-run`: the record was built without calling a model.
 */
export const INVOCATION_STATUSES = [
  "completed",
  "timeout",
  "error",
  "rejected",
  "dry-run",
] as const;
export type InvocationStatus = (typeof INVOCATION_STATUSES)[number];

/**
 * One local-model invocation — an append-only ADVISORY record. It describes a
 * call that already happened. `advisory` is the literal `true`: the output is
 * never a verified fact and never an instruction. A `ModelInvocation` is a
 * SEPARATE local shape — never a `PulseEvent`, `ApprovalIntent`, or
 * `ActionRequest`.
 */
export interface ModelInvocation {
  id: string;
  /** The PulseOS / council task this invocation supports. */
  taskId: string;
  rail: AdapterRail;
  /** The Ollama model id that was (or would be) called. */
  ollamaModel: string;
  /** A short, redacted summary of the prompt — the raw prompt is NOT stored. */
  promptSummary: string;
  /** Length of the (trimmed) prompt in characters. */
  promptChars: number;
  /** The capped, redacted advisory output — empty on timeout/error/dry-run. */
  outputText: string;
  /** Length of `outputText` in characters. */
  outputChars: number;
  status: InvocationStatus;
  /** The per-call timeout that applied (ms). */
  timeoutMs: number;
  /** Wall-clock duration of the call (ms); 0 for a dry run. */
  durationMs: number;
  /** An honest one-line note — what happened, or why it was rejected. */
  note: string;
  /** Always `true` — a model invocation is advisory; it instructs nothing. */
  advisory: true;
  /** ISO-8601 — when the call ran. */
  ranAt: string;
}

/** The exact set of allowed `ModelInvocation` keys — anything else is rejected. */
export const INVOCATION_KEYS = [
  "id",
  "taskId",
  "rail",
  "ollamaModel",
  "promptSummary",
  "promptChars",
  "outputText",
  "outputChars",
  "status",
  "timeoutMs",
  "durationMs",
  "note",
  "advisory",
  "ranAt",
] as const;

/**
 * Keys a `ModelInvocation` must NEVER carry — they would turn an advisory
 * record into an instruction or an authority grant. Mirrors the forbidden-key
 * guards in `schema.ts`, `actions.ts`, `approvals.ts`, and `council.ts`.
 */
export const FORBIDDEN_INVOCATION_KEYS = [
  "command",
  "cmd",
  "exec",
  "run",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "invoke",
  "trigger",
  "callback",
  "webhook",
  "approve",
  "approved",
  "authorize",
  "grant",
  "permission",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
] as const;

const FORBIDDEN_INVOCATION_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_INVOCATION_KEYS);
const INVOCATION_KEY_SET: ReadonlySet<string> = new Set(INVOCATION_KEYS);
const INVOCATION_STATUS_SET: ReadonlySet<string> = new Set(INVOCATION_STATUSES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── Invocation validation ───────────────────────────────────────────────────

export type InvocationValidation =
  | { valid: true; invocation: ModelInvocation }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `ModelInvocation`: shape, the forbidden-key guard,
 * the bounds (`promptChars`/`outputChars`/`timeoutMs`), and the `advisory: true`
 * invariant. A record that fails any check is rejected — the dashboard never
 * displays an unvalidated invocation.
 */
export function validateModelInvocation(raw: unknown): InvocationValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["model invocation is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_INVOCATION_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/authority/secret key forbidden — a model invocation is advisory, never an instruction`,
      );
    } else if (!INVOCATION_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 14 ModelInvocation fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or not a non-empty string");
  }
  if (typeof raw.rail !== "string" || !ADAPTER_RAIL_SET.has(raw.rail)) {
    errors.push("rail: not one of the 4 adapter rails (qwen/deepseek/gemma/gptoss)");
  }
  if (typeof raw.ollamaModel !== "string" || raw.ollamaModel.length === 0) {
    errors.push("ollamaModel: missing or empty");
  }
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0) {
    errors.push("promptSummary: missing or empty");
  }
  if (typeof raw.promptChars !== "number" || raw.promptChars < 0) {
    errors.push("promptChars: not a non-negative number");
  } else if (raw.promptChars > PROMPT_CHARS_MAX) {
    errors.push(`promptChars: ${raw.promptChars} exceeds the ${PROMPT_CHARS_MAX}-char budget`);
  }
  if (typeof raw.outputText !== "string") {
    errors.push("outputText: missing (use an empty string when there is no output)");
  } else if (raw.outputText.length > OUTPUT_CHARS_MAX + 64) {
    errors.push(`outputText: longer than the ${OUTPUT_CHARS_MAX}-char cap`);
  }
  if (typeof raw.outputChars !== "number" || raw.outputChars < 0) {
    errors.push("outputChars: not a non-negative number");
  }
  if (typeof raw.status !== "string" || !INVOCATION_STATUS_SET.has(raw.status)) {
    errors.push("status: not one of completed/timeout/error/rejected/dry-run");
  }
  if (typeof raw.timeoutMs !== "number" || raw.timeoutMs <= 0 || raw.timeoutMs > TIMEOUT_MS_MAX) {
    errors.push(`timeoutMs: not a positive number within the ${TIMEOUT_MS_MAX}ms ceiling`);
  }
  if (typeof raw.durationMs !== "number" || raw.durationMs < 0) {
    errors.push("durationMs: not a non-negative number");
  }
  if (typeof raw.note !== "string") {
    errors.push("note: missing (use an empty string when none)");
  }
  if (raw.advisory !== true) {
    errors.push("advisory: must be the literal true — a model invocation is advisory by construction");
  }
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt as string))) {
    errors.push("ranAt: missing or not an ISO-8601 timestamp");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, invocation: raw as unknown as ModelInvocation };
}

/**
 * Parse the JSONL invocation log (`.pulseos/model-invocations.jsonl`).
 * Read-only and lenient — a line that does not parse, or that fails
 * `validateModelInvocation`, is skipped. Pure.
 */
export function parseInvocationLog(text: string): ModelInvocation[] {
  const out: ModelInvocation[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const validation = validateModelInvocation(parsed);
    if (validation.valid) out.push(validation.invocation);
  }
  return out;
}

// ── Council-event derivation ────────────────────────────────────────────────

/** One council-style event derived from an invocation — for read-only display. */
export interface InvocationCouncilEvent {
  type: Extract<CouncilEventType, "council.model.started" | "council.model.responded">;
  rail: AdapterRail;
  summary: string;
}

/**
 * Derive the council events for one invocation — a `council.model.started` and
 * a `council.model.responded`, the same vocabulary `council.ts` uses. Pure and
 * for DISPLAY only: these events trigger nothing and never enter the PulseEvent
 * log (they are a SEPARATE vocabulary — `council.ts`).
 */
export function deriveInvocationCouncilEvents(inv: ModelInvocation): InvocationCouncilEvent[] {
  return [
    {
      type: "council.model.started",
      rail: inv.rail,
      summary: `${inv.rail} (${inv.ollamaModel}) started — ${inv.promptSummary}`,
    },
    {
      type: "council.model.responded",
      rail: inv.rail,
      summary:
        inv.status === "completed"
          ? `${inv.rail} responded — ${inv.outputChars} chars in ${inv.durationMs}ms (advisory)`
          : `${inv.rail} ${inv.status} — ${inv.note}`,
    },
  ];
}
