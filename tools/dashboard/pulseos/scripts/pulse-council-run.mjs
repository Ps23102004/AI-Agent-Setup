/**
 * pulse-council-run — PulseOS Phase 16: the AI Council runtime executor.
 *
 * This is the real council executor. It takes a task, walks the routing matrix
 * (Phase 14), invokes the local model steps for real (Phase 15 adapter), and
 * assembles an **in-progress** `CouncilRun` for the operator to review.
 *
 * Flow:  task → routing → local-model turns (invoked) + operator/web/infra
 *        turns (recorded `pending`) → in-progress CouncilRun → council log.
 *
 * It NEVER:
 *   - makes an autonomous repo edit, runs a shell command, or spawns a process;
 *   - dispatches the Claude or Codex step — those are operator-review turns,
 *     recorded `pending`; the operator performs and records them;
 *   - calls a web provider (chatgpt/gemini/grok stay `web-gated`, `pending`);
 *   - produces a `finalized` run — every turn it writes is `pending`, so the
 *     Claude + Codex finalization gate stays unreachable without the operator;
 *   - writes any file outside `.pulseos/`.
 *
 * The planning logic here MIRRORS lib/pulse/council-runtime.ts; the parity test
 * (pulse-council-run.test.ts) fails CI on drift.
 *
 * Phase 24 adds the council feedback loop: `feedback` captures a hardened,
 * append-only `LocalModelFeedback` record (advisory evidence — it cannot retry,
 * dispatch, approve, or act); `feedback-list` and `feedback-search` read it
 * back. The feedback logic MIRRORS lib/pulse/feedback.ts; the parity test fails
 * CI on drift.
 *
 * Usage:
 *   node scripts/pulse-council-run.mjs plan --kind coding
 *   node scripts/pulse-council-run.mjs run  --kind coding --task task-16 \
 *        --title "..." --detail "..." [--dry-run]
 *   node scripts/pulse-council-run.mjs feedback --run <runId> --rail qwen \
 *        --kind coding --prompt-summary "..." --response-summary "..." \
 *        --reviewer claude --weakness wrong,missing-context --detail "..." \
 *        [--better-pattern "..."] [--retry yes|no] [--notes "..."]
 *   node scripts/pulse-council-run.mjs feedback-list
 *   node scripts/pulse-council-run.mjs feedback-search --query "..." [--top 5]
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import {
  COUNCIL_DIR,
  COUNCIL_LOG_PATH,
  COUNCIL_TASK_KINDS,
  ROUTING_MATRIX,
  validateCouncilRun,
} from "./pulse-council.mjs";

/** The git-ignored append-only feedback log — MIRRORS feedback.ts FEEDBACK_LOG_FILE. */
export const FEEDBACK_LOG_PATH = join(COUNCIL_DIR, "feedback-log.jsonl");
import {
  MODEL_LOG_PATH,
  appendInvocation,
  callOllama,
  capOutput,
  checkPrompt,
  clampTimeout,
  redactSecrets,
  resolveModel,
  summarizePrompt,
  validateModelInvocation,
} from "./pulse-model.mjs";

/** Mirrors COUNCIL_ROLES in lib/pulse/council-runtime.ts. */
export const COUNCIL_ROLES = {
  codex: "Planner · final reviewer",
  claude: "Operator · executor",
  chatgpt: "Web strategy · synthesis",
  gemini: "Deep research · long context",
  grok: "Critic · alternative reasoning",
  glm: "General reasoning · synthesis",
  qwen: "Coding drafts · refactors",
  deepseek: "Critic · debugging",
  gemma: "Summaries · local synthesis",
  gptoss: "Reasoning · agent helper",
  nomic: "Embeddings · memory search",
  gitnexus: "Repo graph · impact",
  obsidian: "Memory · learning",
  phone: "Notifications (dry-run)",
};

const ADAPTER_RAIL_SET = new Set(["qwen", "deepseek", "gemma", "gptoss"]);
const OPERATOR_RAILS = new Set(["claude", "codex"]);
const WEB_RAILS = new Set(["chatgpt", "gemini", "grok", "glm"]);

/** MIRRORS railExecutionMode. */
export function railExecutionMode(rail) {
  if (ADAPTER_RAIL_SET.has(rail)) return "local-auto";
  if (OPERATOR_RAILS.has(rail)) return "operator-review";
  if (WEB_RAILS.has(rail)) return "web-gated";
  return "infra";
}

/** MIRRORS planRun. */
export function planRun(kind) {
  const path = ROUTING_MATRIX[kind];
  return path.map((step, stepIndex) => {
    const [rail, ...alternativeRails] = step.rails;
    return {
      stepIndex,
      rail,
      alternativeRails,
      role: step.role,
      stage: step.stage,
      mode: railExecutionMode(rail),
    };
  });
}

/** MIRRORS summarizePlan. */
export function summarizePlan(plan) {
  const summary = { total: plan.length, localAuto: 0, operatorReview: 0, webGated: 0, infra: 0 };
  for (const step of plan) {
    if (step.mode === "local-auto") summary.localAuto++;
    else if (step.mode === "operator-review") summary.operatorReview++;
    else if (step.mode === "web-gated") summary.webGated++;
    else summary.infra++;
  }
  return summary;
}

/** Build a small, advisory step prompt — bounded by the Phase 15 prompt budget. */
export function buildStepPrompt(role, title, detail) {
  return [
    `You are a local council model on the "${role}" step. Advisory only.`,
    `Task: ${title}`,
    detail ? `Detail: ${detail}` : "",
    "Respond concisely in a few lines — outline, do not implement.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Append one CouncilRun to the council log. Path-bounded to `.pulseos/`. */
function appendCouncilRun(run) {
  const target = resolve(COUNCIL_LOG_PATH);
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(run)}\n`, "utf8");
  return run;
}

// ── The local-model step (real, bounded invocation) ─────────────────────────

/**
 * Run one local-auto step: invoke the rail's Ollama model (bounded), record a
 * `ModelInvocation`, and return a `CouncilModelTurn` (always `pending` — the
 * output is advisory until the operator reviews it).
 */
async function runLocalStep(step, title, detail, dryRun) {
  const spec = resolveModel(step.rail);
  const prompt = buildStepPrompt(step.role, title, detail);
  const check = checkPrompt(prompt);
  const ranAt = new Date().toISOString();
  const timeoutMs = clampTimeout(spec.timeoutMs);
  const id = `inv:${step.rail}:${Date.now()}:${step.stepIndex}`;

  let outcome;
  if (dryRun || !check.ok) {
    outcome = {
      status: dryRun ? "dry-run" : "rejected",
      durationMs: 0,
      output: "",
      note: dryRun ? "dry-run — no model was called" : `rejected — ${check.error}`,
    };
  } else {
    outcome = await callOllama(spec.ollamaModel, check.prompt, timeoutMs);
  }

  const cappedOutput = redactSecrets(capOutput(outcome.output));
  const invocation = {
    id,
    taskId: step.councilTaskId,
    rail: step.rail,
    ollamaModel: spec.ollamaModel,
    promptSummary: summarizePrompt(check.ok ? check.prompt : prompt),
    promptChars: check.ok ? check.prompt.length : Math.min(prompt.length, 2000),
    outputText: cappedOutput,
    outputChars: cappedOutput.length,
    status: outcome.status,
    timeoutMs,
    durationMs: outcome.durationMs,
    note: outcome.note,
    advisory: true,
    ranAt,
  };
  const v = validateModelInvocation(invocation);
  if (v.valid) appendInvocation(v.invocation);

  const outputSummary =
    outcome.status === "completed" && cappedOutput.trim().length > 0
      ? summarizePrompt(cappedOutput)
      : `model ${outcome.status} — ${outcome.note}`;

  return {
    rail: step.rail,
    role: step.role,
    stage: step.stage,
    outputSummary: outputSummary.length > 0 ? outputSummary : "no output",
    verdict: "pending",
    reviewedBy: null,
    notes: "",
  };
}

/** Build the `pending` turn for a non-local step (operator / web / infra). */
function pendingTurn(step) {
  const noteByMode = {
    "operator-review": `awaiting ${step.rail} — operator performs and records this step`,
    "web-gated": "web rail gated — no live call; recorded pending",
    infra: `${COUNCIL_ROLES[step.rail]} — context/notification step`,
  };
  return {
    rail: step.rail,
    role: step.role,
    stage: step.stage,
    outputSummary: `pending — ${step.role}`,
    verdict: "pending",
    reviewedBy: null,
    notes: noteByMode[step.mode] ?? "pending",
  };
}

// ── Phase 24: the council feedback loop (MIRRORS lib/pulse/feedback.ts) ──────

/** MIRRORS LOCAL_RAILS in lib/pulse/council.ts. */
export const LOCAL_RAILS = ["qwen", "deepseek", "gemma", "gptoss"];
/** MIRRORS WEAKNESS_KINDS in lib/pulse/council.ts. */
export const WEAKNESS_KINDS = ["wrong", "missing-context", "hallucination", "weak-pattern"];

/** MIRRORS FEEDBACK_RECORD_KEYS in lib/pulse/feedback.ts. */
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
];

/** MIRRORS FORBIDDEN_FEEDBACK_KEYS in lib/pulse/feedback.ts. */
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
];

const FEEDBACK_RECORD_KEY_SET = new Set(FEEDBACK_RECORD_KEYS);
const FORBIDDEN_FEEDBACK_KEY_SET = new Set(FORBIDDEN_FEEDBACK_KEYS);
const WEAKNESS_KIND_SET = new Set(WEAKNESS_KINDS);
const TASK_KIND_SET = new Set(COUNCIL_TASK_KINDS);
const LOCAL_RAIL_SET = new Set(LOCAL_RAILS);

const FEEDBACK_SECRET_SHAPES = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/,
  /\b(?:gh[pousr]|github_pat)_[A-Za-z0-9_]{16,}\b/,
  /\bxai-[A-Za-z0-9]{16,}\b/,
  /\bAIza[A-Za-z0-9_-]{20,}\b/,
  /\bBearer\s+[A-Za-z0-9._-]{16,}\b/i,
  /\b[A-Z][A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL)\s*[=:]\s*\S{8,}/,
];

/** MIRRORS looksLikeSecret in lib/pulse/feedback.ts. */
export function looksLikeSecret(text) {
  return FEEDBACK_SECRET_SHAPES.some((re) => re.test(text));
}

/**
 * MIRRORS clipFeedbackText in lib/pulse/feedback.ts. The shared `redactSecrets`
 * (imported from pulse-model.mjs) uses the same 6 secret patterns feedback.ts
 * does, so this clipper is byte-identical to the canonical one.
 */
export function clipFeedbackText(text, max = 280) {
  const oneLine = redactSecrets(String(text)).replace(/\s+/g, " ").trim();
  return oneLine.length <= max ? oneLine : `${oneLine.slice(0, max - 1)}…`;
}

/** MIRRORS buildFeedbackRecord in lib/pulse/feedback.ts. */
export function buildFeedbackRecord(input, id, createdAt) {
  return {
    id,
    runId: input.runId,
    rail: input.rail,
    taskKind: input.taskKind,
    promptSummary: clipFeedbackText(input.promptSummary),
    responseSummary: clipFeedbackText(input.responseSummary),
    reviewer: input.reviewer,
    weaknesses: [...input.weaknesses],
    detail: clipFeedbackText(input.detail),
    betterPattern: clipFeedbackText(input.betterPattern),
    retryRecommended: input.retryRecommended === true,
    reviewNotes: clipFeedbackText(input.reviewNotes),
    createdAt,
  };
}

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS validateFeedbackRecord in lib/pulse/feedback.ts. */
export function validateFeedbackRecord(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["feedback record is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_FEEDBACK_KEY_SET.has(lower)) {
      errors.push(
        `${key}: imperative/retry/dispatch/approval/action/inbound/secret key forbidden`,
      );
    } else if (!FEEDBACK_RECORD_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.runId !== "string" || raw.runId.length === 0)
    errors.push("runId: missing — feedback must cite its council run");
  if (typeof raw.rail !== "string" || !LOCAL_RAIL_SET.has(raw.rail))
    errors.push("rail: not a local rail (qwen/deepseek/gemma/gptoss)");
  if (typeof raw.taskKind !== "string" || !TASK_KIND_SET.has(raw.taskKind))
    errors.push("taskKind: not one of the 9 council task kinds");
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0)
    errors.push("promptSummary: missing");
  if (typeof raw.responseSummary !== "string" || raw.responseSummary.length === 0)
    errors.push("responseSummary: missing");
  if (raw.reviewer !== "claude" && raw.reviewer !== "codex")
    errors.push("reviewer: must be claude or codex");
  if (!Array.isArray(raw.weaknesses) || raw.weaknesses.length === 0) {
    errors.push("weaknesses: missing or empty");
  } else {
    for (const w of raw.weaknesses) {
      if (typeof w !== "string" || !WEAKNESS_KIND_SET.has(w))
        errors.push(`weaknesses: '${String(w)}' is not a known weakness kind`);
    }
  }
  if (typeof raw.detail !== "string" || raw.detail.length === 0) errors.push("detail: missing");
  if (typeof raw.betterPattern !== "string") errors.push("betterPattern: missing");
  if (typeof raw.retryRecommended !== "boolean")
    errors.push("retryRecommended: must be a boolean flag — advisory only");
  if (typeof raw.reviewNotes !== "string") errors.push("reviewNotes: missing");
  if (typeof raw.createdAt !== "string" || Number.isNaN(Date.parse(raw.createdAt)))
    errors.push("createdAt: not an ISO-8601 timestamp");

  for (const field of ["promptSummary", "responseSummary", "detail", "betterPattern", "reviewNotes"]) {
    const v = raw[field];
    if (typeof v === "string" && looksLikeSecret(v))
      errors.push(`${field}: looks like it carries a secret — feedback is rejected`);
  }

  return errors.length > 0 ? { valid: false, errors } : { valid: true, record: raw };
}

/** MIRRORS parseFeedbackLog in lib/pulse/feedback.ts. */
export function parseFeedbackLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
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

/** MIRRORS summarizeFeedback in lib/pulse/feedback.ts. */
export function summarizeFeedback(records) {
  const byRail = {};
  for (const rail of LOCAL_RAILS) byRail[rail] = 0;
  const byWeakness = { wrong: 0, "missing-context": 0, hallucination: 0, "weak-pattern": 0 };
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

const FEEDBACK_STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "it", "for", "on", "with", "as", "by", "at",
]);

function feedbackTokenize(text) {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !FEEDBACK_STOP_WORDS.has(t));
}

/** MIRRORS feedbackSearchText in lib/pulse/feedback.ts. */
export function feedbackSearchText(r) {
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

/** MIRRORS searchFeedback in lib/pulse/feedback.ts. */
export function searchFeedback(query, records, topK) {
  const q = feedbackTokenize(query);
  if (q.length === 0) return [];
  const hits = records.map((record) => {
    const textTokens = new Set(feedbackTokenize(feedbackSearchText(record)));
    const matched = q.filter((t) => textTokens.has(t)).length;
    return { record, score: matched / q.length };
  });
  return hits
    .filter((h) => h.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, topK));
}

/** Append one feedback record to the log. Path-bounded to `.pulseos/`. */
export function appendFeedbackRecord(record, logPath = FEEDBACK_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(FEEDBACK_LOG_PATH) && !target.startsWith(resolve(COUNCIL_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(record)}\n`, "utf8");
  return record;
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

function printPlan(kind) {
  const plan = planRun(kind);
  const s = summarizePlan(plan);
  console.log(`── council run plan · ${kind} ────────────────────────────────`);
  for (const step of plan) {
    console.log(`  ${step.stepIndex + 1}. [${step.mode}] ${step.rail} — ${step.role}`);
  }
  console.log("");
  console.log(
    `${s.total} steps — ${s.localAuto} local-auto, ${s.operatorReview} operator-review, ` +
      `${s.webGated} web-gated, ${s.infra} infra.`,
  );
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-council-run — PulseOS Phase 16 council runtime + Phase 24 feedback loop",
        "",
        "  plan --kind <kind>                       print the run plan",
        "  run  --kind <kind> --task <id> --title <t> [--detail <d>] [--dry-run]",
        "  feedback --run <runId> --rail <r> --kind <kind> \\",
        "           --prompt-summary <t> --response-summary <t> --reviewer <claude|codex> \\",
        "           --weakness <w[,w]> --detail <t> [--better-pattern <t>] \\",
        "           [--retry <yes|no>] [--notes <t>]",
        "  feedback-list                            print recorded feedback",
        "  feedback-search --query <text> [--top 5] keyword-search the feedback log",
        "",
        `kinds: ${COUNCIL_TASK_KINDS.join(" | ")}`,
        `local rails: ${LOCAL_RAILS.join(" | ")} · weaknesses: ${WEAKNESS_KINDS.join(" | ")}`,
        "Invokes local models only. Operator/web/infra steps are recorded pending.",
        "Produces an in-progress CouncilRun — never finalized; that needs operator review.",
        "Feedback is advisory evidence — it cannot retry, dispatch, approve, or act.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "plan") {
    if (!flags.kind || !COUNCIL_TASK_KINDS.includes(flags.kind)) {
      console.error(`--kind must be one of: ${COUNCIL_TASK_KINDS.join(", ")}`);
      process.exit(2);
    }
    printPlan(flags.kind);
    process.exit(0);
  }

  if (cmd === "run") {
    const kind = flags.kind;
    const taskId = flags.task;
    const title = flags.title;
    const detail = flags.detail && flags.detail !== "true" ? flags.detail : "";
    const dryRun = flags["dry-run"] === "true" || flags["dry-run"] === true;

    if (!kind || !COUNCIL_TASK_KINDS.includes(kind)) {
      console.error(`--kind must be one of: ${COUNCIL_TASK_KINDS.join(", ")}`);
      process.exit(2);
    }
    if (!taskId || taskId === "true") {
      console.error("run needs --task <task-id>");
      process.exit(2);
    }
    if (!title || title === "true") {
      console.error("run needs --title <task title>");
      process.exit(2);
    }

    const plan = planRun(kind);
    const requestedAt = new Date().toISOString();
    const runId = `run:${kind}:${Date.now()}`;
    console.log(`── running council ${runId} (${kind}) ${dryRun ? "[dry-run]" : ""}`);

    const turns = [];
    for (const step of plan) {
      if (step.mode === "local-auto") {
        console.log(`  step ${step.stepIndex + 1}: invoking ${step.rail}…`);
        turns.push(await runLocalStep({ ...step, councilTaskId: taskId }, title, detail, dryRun));
      } else {
        turns.push(pendingTurn(step));
      }
    }

    const run = {
      id: runId,
      taskId,
      kind,
      title,
      requestedAt,
      status: turns.length === 0 ? "requested" : "in-progress",
      turns,
      codexVerdict: "pending",
      finalDecision: "",
      feedbackNotes: "",
    };

    const validation = validateCouncilRun(run);
    if (!validation.valid) {
      console.error("internal error — built an invalid CouncilRun:");
      for (const e of validation.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    appendCouncilRun(validation.run);

    const pending = turns.filter((t) => t.verdict === "pending");
    console.log("");
    console.log(`recorded in-progress run ${runId} -> ${COUNCIL_LOG_PATH}`);
    console.log(`local invocations -> ${MODEL_LOG_PATH}`);
    console.log(`${turns.length} turns · ${pending.length} pending operator review`);
    console.log("");
    console.log("next: operator reviews the turns, then finalizes via");
    console.log("  npm run council -- record --file <reviewed-run.json>");
    process.exit(0);
  }

  if (cmd === "feedback") {
    const runId = flags.run;
    const rail = flags.rail;
    const kind = flags.kind;
    const reviewer = flags.reviewer;
    const weaknesses = (flags.weakness && flags.weakness !== "true" ? flags.weakness : "")
      .split(",")
      .map((w) => w.trim())
      .filter(Boolean);
    const flagText = (v) => (typeof v === "string" && v !== "true" ? v : "");

    if (!runId || runId === "true") {
      console.error("feedback needs --run <council-run-id>");
      process.exit(2);
    }
    if (!rail || !LOCAL_RAIL_SET.has(rail)) {
      console.error(`--rail must be one of: ${LOCAL_RAILS.join(", ")}`);
      process.exit(2);
    }
    if (!kind || !TASK_KIND_SET.has(kind)) {
      console.error(`--kind must be one of: ${COUNCIL_TASK_KINDS.join(", ")}`);
      process.exit(2);
    }
    if (reviewer !== "claude" && reviewer !== "codex") {
      console.error("--reviewer must be claude or codex");
      process.exit(2);
    }
    if (weaknesses.length === 0) {
      console.error(`feedback needs --weakness <one or more of: ${WEAKNESS_KINDS.join(", ")}>`);
      process.exit(2);
    }

    const retry = (flagText(flags.retry) || "no").toLowerCase();
    const record = buildFeedbackRecord(
      {
        runId,
        rail,
        taskKind: kind,
        promptSummary: flagText(flags["prompt-summary"]) || "(no prompt summary given)",
        responseSummary: flagText(flags["response-summary"]) || "(no response summary given)",
        reviewer,
        weaknesses,
        detail: flagText(flags.detail) || "(no detail given)",
        betterPattern: flagText(flags["better-pattern"]),
        retryRecommended: retry === "yes" || retry === "true",
        reviewNotes: flagText(flags.notes),
      },
      `fb:${rail}:${Date.now()}`,
      new Date().toISOString(),
    );

    const v = validateFeedbackRecord(record);
    if (!v.valid) {
      console.error("invalid feedback — not recorded:");
      for (const e of v.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    try {
      appendFeedbackRecord(v.record);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
    console.log(`recorded feedback ${v.record.id} (run ${runId}) -> ${FEEDBACK_LOG_PATH}`);
    console.log(
      `  ${rail} · ${kind} · ${weaknesses.join("/")} · retry:${v.record.retryRecommended ? "yes" : "no"} (advisory)`,
    );
    console.log("advisory only — recording feedback re-invokes no model and triggers nothing.");
    console.log("next: `npm run memory -- index` to make this feedback searchable in memory.");
    process.exit(0);
  }

  if (cmd === "feedback-list") {
    if (!existsSync(FEEDBACK_LOG_PATH)) {
      console.log("feedback log is empty");
      process.exit(0);
    }
    const records = parseFeedbackLog(readFileSync(FEEDBACK_LOG_PATH, "utf8"));
    if (records.length === 0) {
      console.log("feedback log has no valid records");
      process.exit(0);
    }
    const s = summarizeFeedback(records);
    console.log("── council feedback log ──────────────────────────────────────");
    for (const r of records) {
      console.log(
        `  ${r.id} · run ${r.runId} · ${r.rail}/${r.taskKind} · ${r.weaknesses.join("/")} · retry:${r.retryRecommended ? "yes" : "no"}`,
      );
      console.log(`      issue: ${r.detail}`);
    }
    console.log("");
    console.log(
      `${s.total} record(s) · ${s.retryRecommended} retry-recommended (advisory) · ` +
        `claude:${s.byReviewer.claude} codex:${s.byReviewer.codex}`,
    );
    process.exit(0);
  }

  if (cmd === "feedback-search") {
    const query = flags.query;
    const topK = flags.top && flags.top !== "true" ? Math.max(1, Number(flags.top)) : 5;
    if (!query || query === "true") {
      console.error('feedback-search needs --query "your question"');
      process.exit(2);
    }
    if (!existsSync(FEEDBACK_LOG_PATH)) {
      console.error("no feedback log — capture feedback first");
      process.exit(1);
    }
    const records = parseFeedbackLog(readFileSync(FEEDBACK_LOG_PATH, "utf8"));
    const hits = searchFeedback(query, records, topK);
    console.log(`── feedback search · "${query}" ──────────────────────────────`);
    console.log(`${records.length} record(s) indexed`);
    console.log("");
    if (hits.length === 0) {
      console.log("no matching feedback found");
    } else {
      for (const h of hits) {
        console.log(`  [${h.score.toFixed(3)}] ${h.record.rail}/${h.record.taskKind} — ${h.record.id}`);
        console.log(`    weaknesses: ${h.record.weaknesses.join(", ")}`);
        console.log(`    issue: ${h.record.detail}`);
        if (h.record.betterPattern) console.log(`    better: ${h.record.betterPattern}`);
        console.log("");
      }
    }
    console.log("Advisory — cited feedback evidence. Recording or reading it triggers nothing.");
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: plan | run | feedback | feedback-list | feedback-search)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}

export { appendCouncilRun, COUNCIL_DIR };
