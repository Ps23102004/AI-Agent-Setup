/**
 * pulse-model — PulseOS Phase 15: the safe local-model invocation CLI.
 *
 * This is the I/O layer the Phase 14 STOP LINE gated: it makes a **real local
 * Ollama call**. It is operator-invoked only — the PulseOS web app never runs
 * it. Every call is bounded:
 *
 *   - prompt budget   — a prompt over PROMPT_CHARS_MAX is REJECTED, not cut;
 *   - output cap      — the response is truncated to OUTPUT_CHARS_MAX;
 *   - token cap       — `options.num_predict` caps generation at the model;
 *   - timeout         — an AbortController aborts the call at the deadline;
 *   - redaction       — the prompt summary and output are secret-redacted;
 *   - local-only      — only the 4 registry rails / installed Ollama models.
 *
 * It NEVER:
 *   - edits a file outside `.pulseos/` — it appends ONE advisory record;
 *   - calls a web provider (OpenAI/Gemini/Grok stay gated);
 *   - runs a shell command, spawns a process, or opens a PTY;
 *   - turns a model's output into an approval or an action.
 *
 * The adapter constants/guards here MIRROR lib/pulse/model-adapter.ts; the
 * parity test (pulse-model.test.ts) fails CI on drift.
 *
 * Usage:
 *   node scripts/pulse-model.mjs models
 *   node scripts/pulse-model.mjs invoke --rail qwen --task task-15 --prompt "..." [--timeout 60000] [--dry-run]
 *   node scripts/pulse-model.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const MODEL_DIR = resolve(HERE, "..", ".pulseos");
export const MODEL_LOG_PATH = join(MODEL_DIR, "model-invocations.jsonl");

const OLLAMA_BASE = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";

/** Mirrors ADAPTER_RAILS in lib/pulse/model-adapter.ts. */
export const ADAPTER_RAILS = ["qwen", "deepseek", "gemma", "gptoss"];

/** Mirrors the bounds in lib/pulse/model-adapter.ts. */
export const PROMPT_CHARS_MAX = 2000;
export const OUTPUT_CHARS_MAX = 4000;
export const TIMEOUT_MS_DEFAULT = 60_000;
export const TIMEOUT_MS_MAX = 120_000;
export const NUM_PREDICT_CAP = 640;

/** Mirrors MODEL_REGISTRY in lib/pulse/model-adapter.ts. */
export const MODEL_REGISTRY = {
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

/** Mirrors INVOCATION_STATUSES / INVOCATION_KEYS. */
export const INVOCATION_STATUSES = ["completed", "timeout", "error", "rejected", "dry-run"];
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
];

/** Mirrors FORBIDDEN_INVOCATION_KEYS. */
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
];

const ADAPTER_RAIL_SET = new Set(ADAPTER_RAILS);
const FORBIDDEN_INVOCATION_KEY_SET = new Set(FORBIDDEN_INVOCATION_KEYS);
const INVOCATION_KEY_SET = new Set(INVOCATION_KEYS);
const INVOCATION_STATUS_SET = new Set(INVOCATION_STATUSES);

/** MIRRORS resolveModel. */
export function resolveModel(rail) {
  return ADAPTER_RAIL_SET.has(rail) ? MODEL_REGISTRY[rail] : null;
}

/** MIRRORS clampTimeout. */
export function clampTimeout(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return TIMEOUT_MS_DEFAULT;
  return Math.min(Math.max(Math.round(ms), 1_000), TIMEOUT_MS_MAX);
}

/** MIRRORS checkPrompt. */
export function checkPrompt(prompt) {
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

/** MIRRORS capOutput. */
export function capOutput(text) {
  if (text.length <= OUTPUT_CHARS_MAX) return text;
  return `${text.slice(0, OUTPUT_CHARS_MAX)}\n…[output capped at ${OUTPUT_CHARS_MAX} chars]`;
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

/** MIRRORS redactSecrets. */
export function redactSecrets(text) {
  let out = text;
  for (const { re, label } of SECRET_PATTERNS) out = out.replace(re, label);
  return out;
}

/** MIRRORS summarizePrompt. */
export function summarizePrompt(prompt) {
  const oneLine = redactSecrets(prompt).replace(/\s+/g, " ").trim();
  return oneLine.length <= 120 ? oneLine : `${oneLine.slice(0, 119)}…`;
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS validateModelInvocation. */
export function validateModelInvocation(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["model invocation is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_INVOCATION_KEY_SET.has(lower)) {
      errors.push(`${key}: imperative/authority/secret key forbidden`);
    } else if (!INVOCATION_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.rail !== "string" || !ADAPTER_RAIL_SET.has(raw.rail))
    errors.push("rail: not one of the 4 adapter rails");
  if (typeof raw.ollamaModel !== "string" || raw.ollamaModel.length === 0)
    errors.push("ollamaModel: missing");
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0)
    errors.push("promptSummary: missing");
  if (typeof raw.promptChars !== "number" || raw.promptChars < 0)
    errors.push("promptChars: not a non-negative number");
  else if (raw.promptChars > PROMPT_CHARS_MAX) errors.push("promptChars: over budget");
  if (typeof raw.outputText !== "string") errors.push("outputText: missing");
  else if (raw.outputText.length > OUTPUT_CHARS_MAX + 64) errors.push("outputText: over cap");
  if (typeof raw.outputChars !== "number" || raw.outputChars < 0)
    errors.push("outputChars: not a non-negative number");
  if (typeof raw.status !== "string" || !INVOCATION_STATUS_SET.has(raw.status))
    errors.push("status: not a known status");
  if (typeof raw.timeoutMs !== "number" || raw.timeoutMs <= 0 || raw.timeoutMs > TIMEOUT_MS_MAX)
    errors.push("timeoutMs: out of range");
  if (typeof raw.durationMs !== "number" || raw.durationMs < 0)
    errors.push("durationMs: not a non-negative number");
  if (typeof raw.note !== "string") errors.push("note: missing");
  if (raw.advisory !== true) errors.push("advisory: must be the literal true");
  if (typeof raw.ranAt !== "string" || Number.isNaN(Date.parse(raw.ranAt)))
    errors.push("ranAt: not an ISO-8601 timestamp");

  return errors.length > 0 ? { valid: false, errors } : { valid: true, invocation: raw };
}

/** Parse the JSONL invocation log, keeping valid records only. MIRRORS parseInvocationLog. */
export function parseInvocationLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateModelInvocation(parsed);
    if (v.valid) out.push(v.invocation);
  }
  return out;
}

/** Append one invocation record. Path-bounded to `.pulseos/`. */
export function appendInvocation(invocation, logPath = MODEL_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(MODEL_LOG_PATH) && !target.startsWith(resolve(MODEL_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(invocation)}\n`, "utf8");
  return invocation;
}

// ── The real (bounded) Ollama call ──────────────────────────────────────────

/**
 * Call a local Ollama model. Bounded: an AbortController aborts at `timeoutMs`,
 * `options.num_predict` caps generation, `stream:false` keeps it one response.
 * Returns `{ status, durationMs, output, note }` — it never throws.
 */
export async function callOllama(ollamaModel, prompt, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(`${OLLAMA_BASE}/api/generate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model: ollamaModel,
        prompt,
        stream: false,
        options: { num_predict: NUM_PREDICT_CAP, temperature: 0.2 },
      }),
      signal: controller.signal,
    });
    const durationMs = Date.now() - start;
    if (!res.ok) {
      return { status: "error", durationMs, output: "", note: `Ollama HTTP ${res.status}` };
    }
    const json = await res.json();
    const output = typeof json.response === "string" ? json.response : "";
    return { status: "completed", durationMs, output, note: "completed within budget" };
  } catch (err) {
    const durationMs = Date.now() - start;
    if (err && err.name === "AbortError") {
      return {
        status: "timeout",
        durationMs,
        output: "",
        note: `aborted at the ${timeoutMs}ms timeout`,
      };
    }
    return {
      status: "error",
      durationMs,
      output: "",
      note: `Ollama unreachable: ${err && err.message ? err.message : String(err)}`,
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
        "pulse-model — PulseOS Phase 15 local-model invocation CLI",
        "",
        "  models                          list the 4 local adapter rails",
        "  invoke --rail <r> --task <id> --prompt <text> [--timeout ms] [--dry-run]",
        "  list                            print recorded invocations",
        "",
        `rails: ${ADAPTER_RAILS.join(" | ")}`,
        "Bounded: tiny prompt, output cap, token cap, timeout, redaction.",
        "Advisory only — output never becomes an approval or an action.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "models") {
    console.log("── local adapter rails ───────────────────────────────────────");
    for (const rail of ADAPTER_RAILS) {
      const m = MODEL_REGISTRY[rail];
      console.log(`  ${rail.padEnd(9)} ${m.ollamaModel.padEnd(20)} ${m.role}  (${m.timeoutMs}ms)`);
    }
    console.log("");
    console.log(`Ollama base: ${OLLAMA_BASE} · prompt<=${PROMPT_CHARS_MAX} · output<=${OUTPUT_CHARS_MAX}`);
    process.exit(0);
  }

  if (cmd === "invoke") {
    const rail = flags.rail ?? flags.model;
    const taskId = flags.task;
    const dryRun = flags["dry-run"] === "true" || flags["dry-run"] === true;
    const spec = resolveModel(rail);

    if (!spec) {
      console.error(`--rail must be one of: ${ADAPTER_RAILS.join(", ")}`);
      process.exit(2);
    }
    if (!taskId || taskId === "true") {
      console.error("invoke needs --task <task-id>");
      process.exit(2);
    }

    let promptText = flags.prompt;
    if (flags["prompt-file"] && flags["prompt-file"] !== "true") {
      try {
        promptText = readFileSync(resolve(flags["prompt-file"]), "utf8");
      } catch (err) {
        console.error(`could not read --prompt-file: ${err.message}`);
        process.exit(1);
      }
    }

    const check = checkPrompt(promptText);
    const ranAt = new Date().toISOString();
    const id = `inv:${rail}:${Date.now()}`;
    const timeoutMs = clampTimeout(flags.timeout ? Number(flags.timeout) : spec.timeoutMs);

    if (!check.ok) {
      // A rejected request is still recorded — an audit trail of the refusal.
      const rejected = {
        id,
        taskId,
        rail,
        ollamaModel: spec.ollamaModel,
        promptSummary: typeof promptText === "string" ? summarizePrompt(promptText) : "(none)",
        promptChars: typeof promptText === "string" ? promptText.trim().length : 0,
        outputText: "",
        outputChars: 0,
        status: "rejected",
        timeoutMs,
        durationMs: 0,
        note: `request rejected — ${check.error}`,
        advisory: true,
        ranAt,
      };
      // promptChars may exceed the budget on a rejection — record it bounded.
      rejected.promptChars = Math.min(rejected.promptChars, PROMPT_CHARS_MAX);
      appendInvocation(rejected);
      console.error(`rejected: ${check.error}`);
      console.log(`recorded rejection ${id} -> ${MODEL_LOG_PATH}`);
      process.exit(1);
    }

    let outcome;
    if (dryRun) {
      outcome = {
        status: "dry-run",
        durationMs: 0,
        output: "",
        note: "dry-run — no model was called; the record was built from the request",
      };
    } else {
      console.log(`invoking ${spec.ollamaModel} (timeout ${timeoutMs}ms)…`);
      outcome = await callOllama(spec.ollamaModel, check.prompt, timeoutMs);
    }

    const cappedOutput = redactSecrets(capOutput(outcome.output));
    const invocation = {
      id,
      taskId,
      rail,
      ollamaModel: spec.ollamaModel,
      promptSummary: summarizePrompt(check.prompt),
      promptChars: check.prompt.length,
      outputText: cappedOutput,
      outputChars: cappedOutput.length,
      status: outcome.status,
      timeoutMs,
      durationMs: outcome.durationMs,
      note: outcome.note,
      advisory: true,
      ranAt,
    };

    const validation = validateModelInvocation(invocation);
    if (!validation.valid) {
      console.error("internal error — built an invalid invocation record:");
      for (const e of validation.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    appendInvocation(validation.invocation);
    console.log(`[${invocation.status}] ${id} · ${rail} · ${invocation.outputChars} chars`);
    console.log(`recorded -> ${MODEL_LOG_PATH}`);
    process.exit(invocation.status === "completed" || invocation.status === "dry-run" ? 0 : 1);
  }

  if (cmd === "list") {
    if (!existsSync(MODEL_LOG_PATH)) {
      console.log("model-invocations log is empty");
      process.exit(0);
    }
    const runs = parseInvocationLog(readFileSync(MODEL_LOG_PATH, "utf8"));
    if (runs.length === 0) {
      console.log("model-invocations log has no valid records");
      process.exit(0);
    }
    for (const r of runs) {
      console.log(`  [${r.status}] ${r.id} · ${r.rail} (${r.ollamaModel}) · ${r.durationMs}ms`);
      console.log(`      prompt: ${r.promptSummary}`);
    }
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: models | invoke | list)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}
