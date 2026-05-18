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
 * Usage:
 *   node scripts/pulse-council-run.mjs plan --kind coding
 *   node scripts/pulse-council-run.mjs run  --kind coding --task task-16 \
 *        --title "..." --detail "..." [--dry-run]
 */

import { appendFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  COUNCIL_DIR,
  COUNCIL_LOG_PATH,
  COUNCIL_TASK_KINDS,
  ROUTING_MATRIX,
  validateCouncilRun,
} from "./pulse-council.mjs";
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
const WEB_RAILS = new Set(["chatgpt", "gemini", "grok"]);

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
        "pulse-council-run — PulseOS Phase 16 AI Council runtime executor",
        "",
        "  plan --kind <kind>                       print the run plan",
        "  run  --kind <kind> --task <id> --title <t> [--detail <d>] [--dry-run]",
        "",
        `kinds: ${COUNCIL_TASK_KINDS.join(" | ")}`,
        "Invokes local models only. Operator/web/infra steps are recorded pending.",
        "Produces an in-progress CouncilRun — never finalized; that needs operator review.",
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

  console.error(`unknown command: ${cmd} (try: plan | run)`);
  process.exit(2);
}

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  main();
}

export { appendCouncilRun, COUNCIL_DIR };
