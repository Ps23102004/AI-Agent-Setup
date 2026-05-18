/**
 * pulse-web — PulseOS Phase 25: the bounded live web-provider call CLI.
 *
 * This is the I/O layer for the ONE bounded live web-provider path Codex
 * authorised. It is operator-invoked only — the PulseOS web app never runs it.
 *
 *   - DEFAULT is `mock`: no network, no key, no cost. A deterministic mock
 *     `WebProviderCall` is recorded.
 *   - `--live` makes ONE real request — to OpenAI only (the one provider with a
 *     live path), one allowlisted low-cost model (`gpt-4o-mini`), one request,
 *     no streaming, no retries.
 *   - Every call is bounded: tiny prompt budget (REJECTED if over, not cut),
 *     output cap, output-token cap, timeout, secret redaction.
 *   - The API key is read at call time from the environment / `.env.local`; it
 *     is NEVER printed, logged, or stored. The record holds only a redacted
 *     prompt summary, the capped redacted output, and cost metadata.
 *   - If a live call fails (no key, timeout, provider error) the CLI degrades
 *     gracefully — it records an honest `error`/`rejected`/`mock` record and
 *     never crashes.
 *
 * It NEVER:
 *   - calls more than one provider (no fan-out), retries, or streams;
 *   - turns a response into an approval or an action;
 *   - runs a shell command, spawns a process, or writes outside `.pulseos/`.
 *
 * The adapter constants/guards here MIRROR lib/pulse/web-provider.ts; the
 * parity test (pulse-web.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-web.mjs providers
 *   node scripts/pulse-web.mjs call --provider openai --task t --prompt "..." [--live] [--timeout ms]
 *   node scripts/pulse-web.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const WEB_DIR = resolve(HERE, "..", ".pulseos");
export const WEB_CALL_LOG_PATH = join(WEB_DIR, "web-calls.jsonl");
const ENV_LOCAL_PATH = resolve(HERE, "..", ".env.local");

/** Mirrors WEB_PROVIDERS in lib/pulse/web-provider.ts. */
export const WEB_PROVIDERS = ["openai", "gemini", "grok"];

/** Mirrors WEB_PROVIDER_REGISTRY in lib/pulse/web-provider.ts. */
export const WEB_PROVIDER_REGISTRY = {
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

/** Mirrors the bounds in lib/pulse/web-provider.ts. */
export const WEB_PROMPT_CHARS_MAX = 1200;
export const WEB_OUTPUT_CHARS_MAX = 2000;
export const WEB_MAX_OUTPUT_TOKENS = 256;
export const WEB_TIMEOUT_MS_DEFAULT = 30_000;
export const WEB_TIMEOUT_MS_MAX = 60_000;

/** Mirrors WEB_CALL_MODES / WEB_CALL_STATUSES / WEB_CALL_KEYS. */
export const WEB_CALL_MODES = ["live", "mock"];
export const WEB_CALL_STATUSES = ["completed", "timeout", "error", "rejected", "mock"];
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
];

/** Mirrors FORBIDDEN_WEB_CALL_KEYS. */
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
];

const WEB_PROVIDER_SET = new Set(WEB_PROVIDERS);
const WEB_CALL_KEY_SET = new Set(WEB_CALL_KEYS);
const FORBIDDEN_WEB_CALL_KEY_SET = new Set(FORBIDDEN_WEB_CALL_KEYS);
const WEB_CALL_STATUS_SET = new Set(WEB_CALL_STATUSES);
const WEB_CALL_MODE_SET = new Set(WEB_CALL_MODES);

/** MIRRORS isWebProvider / resolveProvider. */
export function resolveProvider(name) {
  return WEB_PROVIDER_SET.has(name) ? WEB_PROVIDER_REGISTRY[name] : null;
}

/** MIRRORS clampWebTimeout. */
export function clampWebTimeout(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return WEB_TIMEOUT_MS_DEFAULT;
  return Math.min(Math.max(Math.round(ms), 1_000), WEB_TIMEOUT_MS_MAX);
}

/** MIRRORS checkWebPrompt. */
export function checkWebPrompt(prompt) {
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

/** MIRRORS capWebOutput. */
export function capWebOutput(text) {
  if (text.length <= WEB_OUTPUT_CHARS_MAX) return text;
  return `${text.slice(0, WEB_OUTPUT_CHARS_MAX)}\n…[output capped at ${WEB_OUTPUT_CHARS_MAX} chars]`;
}

const SECRET_PATTERNS = [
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

/** MIRRORS redactWebSecrets. */
export function redactWebSecrets(text) {
  let out = text;
  for (const { re, label } of SECRET_PATTERNS) out = out.replace(re, label);
  return out;
}

/** MIRRORS summarizeWebPrompt. */
export function summarizeWebPrompt(prompt) {
  const oneLine = redactWebSecrets(prompt).replace(/\s+/g, " ").trim();
  return oneLine.length <= 140 ? oneLine : `${oneLine.slice(0, 139)}…`;
}

const MODEL_PRICING = {
  "gpt-4o-mini": { inputPer1M: 0.15, outputPer1M: 0.6 },
};

/** MIRRORS estimateCostUsd. */
export function estimateCostUsd(model, promptTokens, completionTokens) {
  const price = MODEL_PRICING[model];
  if (!price) return 0;
  const cost =
    (Math.max(0, promptTokens) / 1_000_000) * price.inputPer1M +
    (Math.max(0, completionTokens) / 1_000_000) * price.outputPer1M;
  return Math.round(cost * 1_000_000) / 1_000_000;
}

/** MIRRORS estimateTokens. */
export function estimateTokens(chars) {
  return Math.max(0, Math.ceil(chars / 4));
}

/** MIRRORS buildMockCall. */
export function buildMockCall(id, spec, model, taskId, prompt, ranAt) {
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

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS validateWebProviderCall. */
export function validateWebProviderCall(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["web provider call is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_WEB_CALL_KEY_SET.has(lower)) {
      errors.push(`${key}: imperative/authority/secret key forbidden`);
    } else if (!WEB_CALL_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.provider !== "string" || !WEB_PROVIDER_SET.has(raw.provider))
    errors.push("provider: not one of openai/gemini/grok");
  if (typeof raw.model !== "string" || raw.model.length === 0) {
    errors.push("model: missing");
  } else if (
    typeof raw.provider === "string" &&
    WEB_PROVIDER_SET.has(raw.provider) &&
    !WEB_PROVIDER_REGISTRY[raw.provider].modelAllowlist.includes(raw.model)
  ) {
    errors.push(`model: '${raw.model}' is not on the ${raw.provider} model allowlist`);
  }
  if (typeof raw.mode !== "string" || !WEB_CALL_MODE_SET.has(raw.mode))
    errors.push("mode: not one of live/mock");
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0)
    errors.push("promptSummary: missing");
  if (typeof raw.promptChars !== "number" || raw.promptChars < 0)
    errors.push("promptChars: not a non-negative number");
  else if (raw.promptChars > WEB_PROMPT_CHARS_MAX) errors.push("promptChars: over budget");
  if (typeof raw.outputText !== "string") errors.push("outputText: missing");
  else if (raw.outputText.length > WEB_OUTPUT_CHARS_MAX + 64) errors.push("outputText: over cap");
  if (typeof raw.outputChars !== "number" || raw.outputChars < 0)
    errors.push("outputChars: not a non-negative number");
  if (typeof raw.status !== "string" || !WEB_CALL_STATUS_SET.has(raw.status))
    errors.push("status: not a known status");
  if (typeof raw.timeoutMs !== "number" || raw.timeoutMs <= 0 || raw.timeoutMs > WEB_TIMEOUT_MS_MAX)
    errors.push("timeoutMs: out of range");
  if (typeof raw.durationMs !== "number" || raw.durationMs < 0)
    errors.push("durationMs: not a non-negative number");
  if (
    typeof raw.maxOutputTokens !== "number" ||
    raw.maxOutputTokens <= 0 ||
    raw.maxOutputTokens > WEB_MAX_OUTPUT_TOKENS
  )
    errors.push("maxOutputTokens: out of range");
  if (typeof raw.promptTokens !== "number" || raw.promptTokens < 0)
    errors.push("promptTokens: not a non-negative number");
  if (typeof raw.completionTokens !== "number" || raw.completionTokens < 0)
    errors.push("completionTokens: not a non-negative number");
  if (typeof raw.estimatedCostUsd !== "number" || raw.estimatedCostUsd < 0)
    errors.push("estimatedCostUsd: not a non-negative number");
  if (typeof raw.costNote !== "string") errors.push("costNote: missing");
  if (typeof raw.note !== "string") errors.push("note: missing");
  if (raw.advisory !== true) errors.push("advisory: must be the literal true");
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt)))
    errors.push("ranAt: not an ISO-8601 timestamp");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, call: raw };
}

/** MIRRORS parseWebCallLog. */
export function parseWebCallLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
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

/** MIRRORS summarizeWebCalls. */
export function summarizeWebCalls(calls) {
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

/** Append one web call to the log. Path-bounded to `.pulseos/`. */
export function appendWebCall(call, logPath = WEB_CALL_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(WEB_CALL_LOG_PATH) && !target.startsWith(resolve(WEB_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(call)}\n`, "utf8");
  return call;
}

// ── Key resolution (env / .env.local) — the value is NEVER printed ───────────

/**
 * Resolve an API key from the environment, falling back to `.env.local` beside
 * the PulseOS app. Returns `{ present, source }` — it NEVER returns or prints
 * the value to the caller; only the bounded call path below reads the value.
 */
function readKeyFile() {
  const map = {};
  if (!existsSync(ENV_LOCAL_PATH)) return map;
  try {
    for (const line of readFileSync(ENV_LOCAL_PATH, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.length === 0 || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      map[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  } catch {
    /* unreadable — treat as no keys */
  }
  return map;
}

/** Whether a provider's API key is configured — boolean only, never the value. */
export function isKeyConfigured(apiKeyEnv) {
  const fromEnv = process.env[apiKeyEnv];
  if (typeof fromEnv === "string" && fromEnv.trim().length > 0) return true;
  const fromFile = readKeyFile()[apiKeyEnv];
  return typeof fromFile === "string" && fromFile.trim().length > 0;
}

/** Internal — resolve the actual key value for the bounded call. Never logged. */
function resolveKeyValue(apiKeyEnv) {
  const fromEnv = process.env[apiKeyEnv];
  if (typeof fromEnv === "string" && fromEnv.trim().length > 0) return fromEnv.trim();
  const fromFile = readKeyFile()[apiKeyEnv];
  return typeof fromFile === "string" && fromFile.trim().length > 0 ? fromFile.trim() : "";
}

// ── The one bounded live OpenAI call ────────────────────────────────────────

/**
 * Make ONE bounded live request to the OpenAI Chat Completions API. Bounded:
 * an AbortController aborts at `timeoutMs`, `max_tokens` caps generation,
 * `stream:false` keeps it one response. Returns `{ status, durationMs, output,
 * promptTokens, completionTokens, note }` — it never throws and never returns
 * the key. The key is sent only in the Authorization header.
 */
async function callOpenAI(model, prompt, timeoutMs, apiKey) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        max_tokens: WEB_MAX_OUTPUT_TOKENS,
        temperature: 0.2,
        stream: false,
      }),
      signal: controller.signal,
    });
    const durationMs = Date.now() - start;
    if (!res.ok) {
      // Read a bounded, redacted slice of the error body — never the key.
      let detail = "";
      try {
        detail = redactWebSecrets((await res.text()).slice(0, 200));
      } catch {
        /* ignore */
      }
      return {
        status: "error",
        durationMs,
        output: "",
        promptTokens: 0,
        completionTokens: 0,
        note: `OpenAI HTTP ${res.status}${detail ? ` — ${detail}` : ""}`,
      };
    }
    const json = await res.json();
    const output =
      json && json.choices && json.choices[0] && json.choices[0].message
        ? String(json.choices[0].message.content ?? "")
        : "";
    const usage = json && json.usage ? json.usage : {};
    return {
      status: "completed",
      durationMs,
      output,
      promptTokens: typeof usage.prompt_tokens === "number" ? usage.prompt_tokens : 0,
      completionTokens: typeof usage.completion_tokens === "number" ? usage.completion_tokens : 0,
      note: "completed within budget",
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    if (err && err.name === "AbortError") {
      return {
        status: "timeout",
        durationMs,
        output: "",
        promptTokens: 0,
        completionTokens: 0,
        note: `aborted at the ${timeoutMs}ms timeout`,
      };
    }
    return {
      status: "error",
      durationMs,
      output: "",
      promptTokens: 0,
      completionTokens: 0,
      note: `OpenAI unreachable: ${redactWebSecrets(err && err.message ? err.message : String(err))}`,
    };
  } finally {
    clearTimeout(timer);
  }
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

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-web — PulseOS Phase 25 bounded live web-provider call CLI",
        "",
        "  providers                       list the web providers + key/live status",
        "  call --provider <p> --task <id> --prompt <text> [--live] [--timeout ms] [--model m]",
        "  list                            print recorded web calls",
        "",
        `providers: ${WEB_PROVIDERS.join(" | ")} — live path: openai only`,
        "Default is mock (no network, no key, no cost). --live makes ONE real request.",
        "Bounded: tiny prompt, output cap, token cap, timeout, secret redaction.",
        "Advisory only — a response never becomes an approval or an action.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "providers") {
    console.log("── web providers ─────────────────────────────────────────────");
    for (const name of WEB_PROVIDERS) {
      const spec = WEB_PROVIDER_REGISTRY[name];
      const configured = isKeyConfigured(spec.apiKeyEnv);
      console.log(
        `  ${spec.label.padEnd(8)} ${spec.defaultModel.padEnd(18)} ` +
          `key:${configured ? "configured" : "missing"} · ` +
          `live-path:${spec.liveEnabled ? "enabled" : "gated"}`,
      );
    }
    console.log("");
    console.log("Key status is a presence check only — no key value is ever printed.");
    console.log(`Bounds: prompt<=${WEB_PROMPT_CHARS_MAX} · output<=${WEB_OUTPUT_CHARS_MAX} · max-tokens<=${WEB_MAX_OUTPUT_TOKENS}`);
    process.exit(0);
  }

  if (cmd === "call") {
    const provider = flags.provider;
    const taskId = flags.task;
    const spec = resolveProvider(provider);
    const live = flags.live === "true" || flags.live === true;

    if (!spec) {
      console.error(`--provider must be one of: ${WEB_PROVIDERS.join(", ")}`);
      process.exit(2);
    }
    if (!taskId || taskId === "true") {
      console.error("call needs --task <task-id>");
      process.exit(2);
    }
    const model = flags.model && flags.model !== "true" ? flags.model : spec.defaultModel;
    if (!spec.modelAllowlist.includes(model)) {
      console.error(`--model '${model}' is not on the ${provider} allowlist: ${spec.modelAllowlist.join(", ")}`);
      process.exit(2);
    }

    const check = checkWebPrompt(flags.prompt);
    if (!check.ok) {
      console.error(`rejected: ${check.error}`);
      process.exit(2);
    }
    const timeoutMs = clampWebTimeout(flags.timeout ? Number(flags.timeout) : WEB_TIMEOUT_MS_DEFAULT);
    const ranAt = new Date().toISOString();
    const id = `web:${provider}:${Date.now()}`;

    // ── The mock path (default) ──────────────────────────────────────────────
    let goLive = live;
    if (live && !spec.liveEnabled) {
      console.log(`note: ${spec.label} has no live path in Phase 25 (openai only) — using mock.`);
      goLive = false;
    }
    if (goLive && !isKeyConfigured(spec.apiKeyEnv)) {
      console.log(
        `note: --live requested but ${spec.apiKeyEnv} is not configured — graceful fallback to mock.`,
      );
      goLive = false;
    }

    if (!goLive) {
      const mock = buildMockCall(id, spec, model, taskId, check.prompt, ranAt);
      const v = validateWebProviderCall(mock);
      if (!v.valid) {
        console.error("internal error — built an invalid mock call:");
        for (const e of v.errors) console.error(`  - ${e}`);
        process.exit(1);
      }
      appendWebCall(v.call);
      console.log(`[mock] ${id} · ${spec.label}/${model} · ${mock.outputChars} chars · $0`);
      console.log(`recorded -> ${WEB_CALL_LOG_PATH}`);
      console.log("mock call — no network, no key, no cost. Pass --live for one real request.");
      process.exit(0);
    }

    // ── The one bounded live path ────────────────────────────────────────────
    console.log(`cost warning: this makes ONE real ${spec.label} request (${model}).`);
    console.log(`bounds: prompt ${check.prompt.length} chars · max ${WEB_MAX_OUTPUT_TOKENS} output tokens · ${timeoutMs}ms timeout`);
    console.log(`calling ${spec.label} ${model}…`);

    const apiKey = resolveKeyValue(spec.apiKeyEnv);
    const outcome = await callOpenAI(model, check.prompt, timeoutMs, apiKey);
    const cappedOutput = redactWebSecrets(capWebOutput(outcome.output));
    const promptTokens =
      outcome.promptTokens > 0 ? outcome.promptTokens : estimateTokens(check.prompt.length);
    const completionTokens =
      outcome.completionTokens > 0 ? outcome.completionTokens : estimateTokens(cappedOutput.length);
    const estimatedCostUsd =
      outcome.status === "completed" ? estimateCostUsd(model, promptTokens, completionTokens) : 0;

    const call = {
      id,
      taskId,
      provider: spec.provider,
      model,
      mode: "live",
      promptSummary: summarizeWebPrompt(check.prompt),
      promptChars: check.prompt.length,
      outputText: cappedOutput,
      outputChars: cappedOutput.length,
      status: outcome.status,
      timeoutMs,
      durationMs: outcome.durationMs,
      maxOutputTokens: WEB_MAX_OUTPUT_TOKENS,
      promptTokens,
      completionTokens,
      estimatedCostUsd,
      costNote:
        outcome.status === "completed"
          ? `~$${estimatedCostUsd.toFixed(6)} — ${promptTokens} prompt + ${completionTokens} completion tokens (advisory estimate)`
          : `no cost — call ${outcome.status}`,
      note: outcome.note,
      advisory: true,
      ranAt,
    };

    const v = validateWebProviderCall(call);
    if (!v.valid) {
      console.error("internal error — built an invalid web call record:");
      for (const e of v.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    appendWebCall(v.call);
    console.log("");
    console.log(`[${call.status}] ${id} · ${spec.label}/${model} · ${call.outputChars} chars · ${call.durationMs}ms`);
    console.log(`cost: ${call.costNote}`);
    console.log(`recorded -> ${WEB_CALL_LOG_PATH}`);
    console.log("advisory only — this response is a council event, never an approval or action.");
    process.exit(call.status === "completed" ? 0 : 1);
  }

  if (cmd === "list") {
    if (!existsSync(WEB_CALL_LOG_PATH)) {
      console.log("web-calls log is empty");
      process.exit(0);
    }
    const calls = parseWebCallLog(readFileSync(WEB_CALL_LOG_PATH, "utf8"));
    if (calls.length === 0) {
      console.log("web-calls log has no valid records");
      process.exit(0);
    }
    const s = summarizeWebCalls(calls);
    for (const c of calls) {
      console.log(`  [${c.status}/${c.mode}] ${c.id} · ${c.provider}/${c.model} · ${c.durationMs}ms · $${c.estimatedCostUsd.toFixed(6)}`);
      console.log(`      prompt: ${c.promptSummary}`);
    }
    console.log("");
    console.log(
      `${s.total} call(s) · ${s.live} live · ${s.mock} mock · ` +
        `total est. cost ~$${s.totalEstimatedCostUsd.toFixed(6)}`,
    );
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: providers | call | list)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}
