/**
 * PulseOS — Phase 25: the bounded web-provider call adapter (the pure half).
 *
 * Phases 15–16 let PulseOS call **local** Ollama models. Every web rail
 * (OpenAI / Gemini / Grok) stayed gated — "env-configured, no live call".
 * Phase 25 opens exactly ONE bounded live path: a single operator-invoked
 * request to ONE web provider, behind an explicit `--live` flag. Without that
 * flag the path is a deterministic **mock** — no network, no key, no cost.
 *
 * This module is the pure half — the provider registry, the bounds, the
 * `WebProviderCall` record, mock construction, cost estimation, and validation.
 * The real `fetch`, the timeout, the key read, and the append are in the CLI
 * (`scripts/pulse-web.mjs`); the PulseOS web app calls no provider.
 *
 * What a `WebProviderCall` is — by construction, not by configuration:
 *
 *   - An **append-only ADVISORY record** of one web call. `advisory` is the
 *     literal `true`: the response is never a verified fact, never an approval,
 *     never an instruction. It cannot become an `ApprovalIntent` or an
 *     `ActionRequest` — this module imports nothing from `approvals`,
 *     `actions`, or `action-gateway`.
 *   - **Bounded.** A tiny prompt budget (`WEB_PROMPT_CHARS_MAX`), an output cap
 *     (`WEB_OUTPUT_CHARS_MAX`), an output-token cap (`WEB_MAX_OUTPUT_TOKENS`),
 *     and a timeout. `promptSummary` and `outputText` are secret-redacted.
 *   - **One provider, one request.** No multi-provider fan-out; no streaming;
 *     no retries. The model allowlist is tiny and low-cost.
 *   - **Cost-visible.** Every call records `estimatedCostUsd` + a `costNote`.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-24-27.md (Codex boundary —
 * "one bounded live web-provider call, OpenAI first; hard bounds; redacted
 * record; cost metadata; advisory, never executable; no fan-out, no retries").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import type { CouncilEventType } from "./council";

// ── Web providers ───────────────────────────────────────────────────────────

/** The 3 registered web providers. Phase 25 enables a live path for OpenAI only. */
export const WEB_PROVIDERS = ["openai", "gemini", "grok"] as const;
export type WebProvider = (typeof WEB_PROVIDERS)[number];

/** One web provider's specification. Metadata only — no handler, no key. */
export interface WebProviderSpec {
  provider: WebProvider;
  label: string;
  /** The env var the API key is read from at call time (never stored here). */
  apiKeyEnv: string;
  /** The council rail this provider maps to. */
  councilRail: string;
  /** The allowlisted model ids — the only models the live path may request. */
  modelAllowlist: string[];
  /** The default model — small and low-cost. */
  defaultModel: string;
  /**
   * Whether Phase 25 wires a LIVE path for this provider. Only OpenAI is `true`
   * — Codex authorised exactly one web rail. Gemini / Grok stay mock-only.
   */
  liveEnabled: boolean;
}

/**
 * The web-provider registry. Codex authorised **OpenAI first** — so OpenAI is
 * the one provider with `liveEnabled: true`, on a tiny, low-cost model
 * allowlist (`gpt-4o-mini`). Gemini and Grok are registered for the mock path
 * and the dashboard posture only; a live call to either stays gated.
 */
export const WEB_PROVIDER_REGISTRY: Record<WebProvider, WebProviderSpec> = {
  openai: {
    provider: "openai",
    label: "OpenAI",
    apiKeyEnv: "OPENAI_API_KEY",
    councilRail: "chatgpt",
    modelAllowlist: ["gpt-4o-mini"],
    defaultModel: "gpt-4o-mini",
    liveEnabled: true,
  },
  gemini: {
    provider: "gemini",
    label: "Gemini",
    apiKeyEnv: "GEMINI_API_KEY",
    councilRail: "gemini",
    modelAllowlist: ["gemini-2.5-flash"],
    defaultModel: "gemini-2.5-flash",
    liveEnabled: false,
  },
  grok: {
    provider: "grok",
    label: "Grok",
    apiKeyEnv: "XAI_API_KEY",
    councilRail: "grok",
    modelAllowlist: ["grok-3-mini"],
    defaultModel: "grok-3-mini",
    liveEnabled: false,
  },
};

const WEB_PROVIDER_SET: ReadonlySet<string> = new Set(WEB_PROVIDERS);

/** Whether `name` is one of the 3 registered web providers. */
export function isWebProvider(name: string): name is WebProvider {
  return WEB_PROVIDER_SET.has(name);
}

/** Resolve a provider name to its spec, or `null` when it is not a provider. */
export function resolveProvider(name: string): WebProviderSpec | null {
  return isWebProvider(name) ? WEB_PROVIDER_REGISTRY[name] : null;
}

// ── Bounds ──────────────────────────────────────────────────────────────────

/** Prompt budget — tiny prompts only. A longer prompt is REJECTED, not cut. */
export const WEB_PROMPT_CHARS_MAX = 1200;
/** Output cap — a response is truncated to this before it is recorded. */
export const WEB_OUTPUT_CHARS_MAX = 2000;
/** Output-token cap handed to the provider (`max_tokens`). */
export const WEB_MAX_OUTPUT_TOKENS = 256;
/** Default per-call timeout (ms). */
export const WEB_TIMEOUT_MS_DEFAULT = 30_000;
/** Hard ceiling on the per-call timeout (ms) — the CLI clamps to this. */
export const WEB_TIMEOUT_MS_MAX = 60_000;

/** Clamp a requested timeout into `[1000, WEB_TIMEOUT_MS_MAX]`. */
export function clampWebTimeout(ms: number): number {
  if (!Number.isFinite(ms) || ms <= 0) return WEB_TIMEOUT_MS_DEFAULT;
  return Math.min(Math.max(Math.round(ms), 1_000), WEB_TIMEOUT_MS_MAX);
}

export type WebPromptCheck = { ok: true; prompt: string } | { ok: false; error: string };

/** Check a prompt against the tiny-prompt budget. Rejects — never truncates. */
export function checkWebPrompt(prompt: unknown): WebPromptCheck {
  if (typeof prompt !== "string") return { ok: false, error: "prompt: not a string" };
  const trimmed = prompt.trim();
  if (trimmed.length === 0) return { ok: false, error: "prompt: empty" };
  if (trimmed.length > WEB_PROMPT_CHARS_MAX) {
    return {
      ok: false,
      error: `prompt: ${trimmed.length} chars exceeds the ${WEB_PROMPT_CHARS_MAX}-char tiny-prompt budget`,
    };
  }
  return { ok: true, prompt: trimmed };
}

/** Truncate web output to `WEB_OUTPUT_CHARS_MAX`, marking elision honestly. */
export function capWebOutput(text: string): string {
  if (text.length <= WEB_OUTPUT_CHARS_MAX) return text;
  return `${text.slice(0, WEB_OUTPUT_CHARS_MAX)}\n…[output capped at ${WEB_OUTPUT_CHARS_MAX} chars]`;
}

/** Secret-shape redaction patterns — masks a match before it is recorded. */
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

/** Mask anything that looks like a secret. Pure — never parses. */
export function redactWebSecrets(text: string): string {
  let out = text;
  for (const { re, label } of SECRET_PATTERNS) out = out.replace(re, label);
  return out;
}

/** Build a short, redacted prompt summary for the log (raw prompt not stored). */
export function summarizeWebPrompt(prompt: string): string {
  const oneLine = redactWebSecrets(prompt).replace(/\s+/g, " ").trim();
  return oneLine.length <= 140 ? oneLine : `${oneLine.slice(0, 139)}…`;
}

// ── Cost estimation ─────────────────────────────────────────────────────────

/**
 * Per-1M-token USD prices for the allowlisted models — a small, advisory
 * estimate. `gpt-4o-mini` is deliberately the cheapest stable OpenAI model.
 */
const MODEL_PRICING: Record<string, { inputPer1M: number; outputPer1M: number }> = {
  "gpt-4o-mini": { inputPer1M: 0.15, outputPer1M: 0.6 },
};

/**
 * Estimate the USD cost of a call from token counts. Returns 0 for an unknown
 * model. Advisory — a rounded estimate, never a billed figure. Pure.
 */
export function estimateCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const price = MODEL_PRICING[model];
  if (!price) return 0;
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * price.inputPer1M +
    (Math.max(0, completionTokens) / 1_000_000) * price.outputPer1M;
  // Round to 6 decimal places — sub-cent calls must not round to 0.
  return Math.round(cost * 1_000_000) / 1_000_000;
}

/** A rough token estimate from character count (~4 chars/token). Pure. */
export function estimateTokens(chars: number): number {
  return Math.max(0, Math.ceil(chars / 4));
}

// ── The call record ─────────────────────────────────────────────────────────

/** A web call's mode — a real live request, or a deterministic mock. */
export const WEB_CALL_MODES = ["live", "mock"] as const;
export type WebCallMode = (typeof WEB_CALL_MODES)[number];

/**
 * A web call's outcome:
 *  - `completed` — the provider answered within budget.
 *  - `timeout`   — the call hit the per-call timeout and was aborted.
 *  - `error`     — the provider was unreachable or returned an error.
 *  - `rejected`  — the request failed a guard (bad provider/model, oversize prompt).
 *  - `mock`      — a mock call: the record was built without a network request.
 */
export const WEB_CALL_STATUSES = ["completed", "timeout", "error", "rejected", "mock"] as const;
export type WebCallStatus = (typeof WEB_CALL_STATUSES)[number];

/**
 * One web-provider call — an append-only ADVISORY record. `advisory` is the
 * literal `true`: the response is never a verified fact and never an
 * instruction. A `WebProviderCall` is a SEPARATE local shape — never a
 * `PulseEvent`, `ApprovalIntent`, or `ActionRequest`.
 */
export interface WebProviderCall {
  id: string;
  /** The PulseOS / council task this call supports. */
  taskId: string;
  provider: WebProvider;
  /** The model id that was (or would be) requested — always allowlisted. */
  model: string;
  /** `live` (a real request) or `mock` (built without network). */
  mode: WebCallMode;
  /** A short, redacted summary of the prompt — the raw prompt is NOT stored. */
  promptSummary: string;
  /** Length of the (trimmed) prompt in characters. */
  promptChars: number;
  /** The capped, redacted advisory output — empty on timeout/error/rejected. */
  outputText: string;
  /** Length of `outputText` in characters. */
  outputChars: number;
  status: WebCallStatus;
  /** The per-call timeout that applied (ms). */
  timeoutMs: number;
  /** Wall-clock duration of the call (ms); 0 for a mock. */
  durationMs: number;
  /** The output-token cap that was requested. */
  maxOutputTokens: number;
  /** Prompt tokens — from the provider's `usage`, or an estimate; 0 if unknown. */
  promptTokens: number;
  /** Completion tokens — from the provider's `usage`, or an estimate; 0 if unknown. */
  completionTokens: number;
  /** The advisory USD cost estimate — a rounded figure, never a billed amount. */
  estimatedCostUsd: number;
  /** An honest one-line cost note. */
  costNote: string;
  /** An honest one-line note — what happened, or why it was rejected. */
  note: string;
  /** Always `true` — a web call is advisory; it instructs nothing. */
  advisory: true;
  /** ISO-8601 — when the call ran. */
  ranAt: string;
}

/** The exact set of allowed `WebProviderCall` keys — anything else is rejected. */
export const WEB_CALL_KEYS = [
  "id",
  "taskId",
  "provider",
  "model",
  "mode",
  "promptSummary",
  "promptChars",
  "outputText",
  "outputChars",
  "status",
  "timeoutMs",
  "durationMs",
  "maxOutputTokens",
  "promptTokens",
  "completionTokens",
  "estimatedCostUsd",
  "costNote",
  "note",
  "advisory",
  "ranAt",
] as const;

/**
 * Keys a `WebProviderCall` must NEVER carry — they would turn an advisory
 * record into an instruction, an authority grant, or a leaked secret. Mirrors
 * the forbidden-key guards across the PulseOS schema.
 */
export const FORBIDDEN_WEB_CALL_KEYS = [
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
  "invoke",
  "trigger",
  "callback",
  "webhook",
  "approve",
  "approved",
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
] as const;

const WEB_CALL_KEY_SET: ReadonlySet<string> = new Set(WEB_CALL_KEYS);
const FORBIDDEN_WEB_CALL_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_WEB_CALL_KEYS);
const WEB_CALL_STATUS_SET: ReadonlySet<string> = new Set(WEB_CALL_STATUSES);
const WEB_CALL_MODE_SET: ReadonlySet<string> = new Set(WEB_CALL_MODES);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── Mock construction ───────────────────────────────────────────────────────

/**
 * Build a deterministic MOCK `WebProviderCall` — the default path when `--live`
 * is not passed. No network, no key, no cost. Pure: `id` and `ranAt` are
 * passed in. The mock output states plainly that it is a mock.
 */
export function buildMockCall(
  id: string,
  spec: WebProviderSpec,
  model: string,
  taskId: string,
  prompt: string,
  ranAt: string,
): WebProviderCall {
  const promptSummary = summarizeWebPrompt(prompt);
  const mockOutput =
    `[mock ${spec.label} response] PulseOS Phase 25 mock path — no live request was made. ` +
    `A live call needs the --live flag and ${spec.apiKeyEnv} set. The advisory ` +
    `response would appear here.`;
  const capped = redactWebSecrets(capWebOutput(mockOutput));
  return {
    id,
    taskId,
    provider: spec.provider,
    model,
    mode: "mock",
    promptSummary,
    promptChars: prompt.trim().length,
    outputText: capped,
    outputChars: capped.length,
    status: "mock",
    timeoutMs: WEB_TIMEOUT_MS_DEFAULT,
    durationMs: 0,
    maxOutputTokens: WEB_MAX_OUTPUT_TOKENS,
    promptTokens: 0,
    completionTokens: 0,
    estimatedCostUsd: 0,
    costNote: "mock — no live request, no token usage, no cost",
    note: "mock call — the record was built without a network request",
    advisory: true,
    ranAt,
  };
}

// ── Validation ──────────────────────────────────────────────────────────────

export type WebCallValidation =
  | { valid: true; call: WebProviderCall }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `WebProviderCall`: the exact-key + forbidden-key
 * guards, the bounds (`promptChars` / `outputChars` / `timeoutMs` /
 * `maxOutputTokens`), the `advisory: true` invariant, and a non-negative
 * `estimatedCostUsd`. A record that fails any check is rejected — the
 * dashboard never displays an unvalidated web call.
 */
export function validateWebProviderCall(raw: unknown): WebCallValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["web provider call is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_WEB_CALL_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/authority/secret key forbidden — a web call is advisory, never an instruction`,
      );
    } else if (!WEB_CALL_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the ${WEB_CALL_KEYS.length} WebProviderCall fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or empty");
  }
  if (typeof raw.provider !== "string" || !WEB_PROVIDER_SET.has(raw.provider)) {
    errors.push("provider: not one of openai/gemini/grok");
  }
  if (typeof raw.model !== "string" || raw.model.length === 0) {
    errors.push("model: missing or empty");
  } else if (
    typeof raw.provider === "string" &&
    WEB_PROVIDER_SET.has(raw.provider) &&
    !WEB_PROVIDER_REGISTRY[raw.provider as WebProvider].modelAllowlist.includes(raw.model)
  ) {
    errors.push(`model: '${raw.model}' is not on the ${raw.provider} model allowlist`);
  }
  if (typeof raw.mode !== "string" || !WEB_CALL_MODE_SET.has(raw.mode)) {
    errors.push("mode: not one of live/mock");
  }
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0) {
    errors.push("promptSummary: missing or empty");
  }
  if (typeof raw.promptChars !== "number" || raw.promptChars < 0) {
    errors.push("promptChars: not a non-negative number");
  } else if (raw.promptChars > WEB_PROMPT_CHARS_MAX) {
    errors.push(`promptChars: ${raw.promptChars} exceeds the ${WEB_PROMPT_CHARS_MAX}-char budget`);
  }
  if (typeof raw.outputText !== "string") {
    errors.push("outputText: missing (use an empty string when there is no output)");
  } else if (raw.outputText.length > WEB_OUTPUT_CHARS_MAX + 64) {
    errors.push(`outputText: longer than the ${WEB_OUTPUT_CHARS_MAX}-char cap`);
  }
  if (typeof raw.outputChars !== "number" || raw.outputChars < 0) {
    errors.push("outputChars: not a non-negative number");
  }
  if (typeof raw.status !== "string" || !WEB_CALL_STATUS_SET.has(raw.status)) {
    errors.push("status: not one of completed/timeout/error/rejected/mock");
  }
  if (typeof raw.timeoutMs !== "number" || raw.timeoutMs <= 0 || raw.timeoutMs > WEB_TIMEOUT_MS_MAX) {
    errors.push(`timeoutMs: not a positive number within the ${WEB_TIMEOUT_MS_MAX}ms ceiling`);
  }
  if (typeof raw.durationMs !== "number" || raw.durationMs < 0) {
    errors.push("durationMs: not a non-negative number");
  }
  if (
    typeof raw.maxOutputTokens !== "number" ||
    raw.maxOutputTokens <= 0 ||
    raw.maxOutputTokens > WEB_MAX_OUTPUT_TOKENS
  ) {
    errors.push(`maxOutputTokens: not a positive number within the ${WEB_MAX_OUTPUT_TOKENS}-token cap`);
  }
  if (typeof raw.promptTokens !== "number" || raw.promptTokens < 0) {
    errors.push("promptTokens: not a non-negative number");
  }
  if (typeof raw.completionTokens !== "number" || raw.completionTokens < 0) {
    errors.push("completionTokens: not a non-negative number");
  }
  if (typeof raw.estimatedCostUsd !== "number" || raw.estimatedCostUsd < 0) {
    errors.push("estimatedCostUsd: not a non-negative number");
  }
  if (typeof raw.costNote !== "string") {
    errors.push("costNote: missing (use an empty string when none)");
  }
  if (typeof raw.note !== "string") {
    errors.push("note: missing (use an empty string when none)");
  }
  if (raw.advisory !== true) {
    errors.push("advisory: must be the literal true — a web call is advisory by construction");
  }
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt as string))) {
    errors.push("ranAt: missing or not an ISO-8601 timestamp");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, call: raw as unknown as WebProviderCall };
}

/**
 * Parse the JSONL web-call log (`.pulseos/web-calls.jsonl`). Read-only and
 * lenient — a line that does not parse, or that fails `validateWebProviderCall`,
 * is skipped. Pure.
 */
export function parseWebCallLog(text: string): WebProviderCall[] {
  const out: WebProviderCall[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateWebProviderCall(parsed);
    if (v.valid) out.push(v.call);
  }
  return out;
}

// ── Summary ─────────────────────────────────────────────────────────────────

/** Counts of a web-call log — live vs mock, completed, and the total cost. */
export interface WebCallSummary {
  total: number;
  live: number;
  mock: number;
  completed: number;
  /** Sum of `estimatedCostUsd` across the log — advisory. */
  totalEstimatedCostUsd: number;
}

/** Summarize a web-call log. Pure — counts only; it triggers nothing. */
export function summarizeWebCalls(calls: WebProviderCall[]): WebCallSummary {
  let totalCost = 0;
  for (const c of calls) totalCost += c.estimatedCostUsd;
  return {
    total: calls.length,
    live: calls.filter((c) => c.mode === "live").length,
    mock: calls.filter((c) => c.mode === "mock").length,
    completed: calls.filter((c) => c.status === "completed").length,
    totalEstimatedCostUsd: Math.round(totalCost * 1_000_000) / 1_000_000,
  };
}

// ── Council-event derivation ────────────────────────────────────────────────

/** One council-style event derived from a web call — for read-only display. */
export interface WebCallCouncilEvent {
  type: Extract<CouncilEventType, "council.model.started" | "council.model.responded">;
  rail: string;
  summary: string;
}

/**
 * Derive the council events for one web call — a `council.model.started` and a
 * `council.model.responded`, the SAME advisory vocabulary `council.ts` uses.
 * Pure and for DISPLAY only: these events trigger nothing and never enter the
 * PulseEvent log. A web call's response is an advisory council event — never
 * an approval and never an action.
 */
export function deriveWebCallCouncilEvents(call: WebProviderCall): WebCallCouncilEvent[] {
  const spec = WEB_PROVIDER_REGISTRY[call.provider];
  return [
    {
      type: "council.model.started",
      rail: spec.councilRail,
      summary: `${spec.label} (${call.model}, ${call.mode}) started — ${call.promptSummary}`,
    },
    {
      type: "council.model.responded",
      rail: spec.councilRail,
      summary:
        call.status === "completed"
          ? `${spec.label} responded — ${call.outputChars} chars, ~$${call.estimatedCostUsd.toFixed(6)} (advisory)`
          : `${spec.label} ${call.status} — ${call.note}`,
    },
  ];
}
