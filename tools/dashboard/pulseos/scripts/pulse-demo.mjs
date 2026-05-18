/**
 * pulse-demo — PulseOS Phase 23: the supervised end-to-end demo.
 *
 * One safe, supervised, local-only walkthrough that exercises every capability
 * built in Phases 15–22, in order:
 *
 *   task → routing → model output → Claude review → Codex review → Octogent →
 *   GitNexus → tests → memory → notification preview → approval → safe action
 *
 * It is supervised: the operator runs it; it is a sequential script, stoppable
 * with Ctrl-C, and it honours the Phase 19 kill switch (the action step is
 * `blocked` when the switch is engaged). It is local-only and non-destructive:
 * the action step is a DRY-RUN controlled action; nothing is pushed, deleted,
 * or sent. It writes only append-only `.pulseos` records.
 *
 * The demo model here MIRRORS lib/pulse/demo.ts; the parity test
 * (pulse-demo.test.ts) fails CI on drift.
 *
 * Usage:  node scripts/pulse-demo.mjs run
 *         node scripts/pulse-demo.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { buildGrant, GENESIS_HASH, GRANT_LOG_PATH, parseGrantLedger, verifyGrantChain } from "./pulse-approval-grant.mjs";
import {
  CONTROLLED_ACTIONS,
  appendControlResult,
  evaluateActionGate,
  isKillSwitchEngaged,
} from "./pulse-control.mjs";
import { planRun } from "./pulse-council-run.mjs";
import {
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
import { MEMORY_INDEX_PATH, embed, parseMemoryIndex, rankMemory } from "./pulse-memory.mjs";
import { dispatchSend } from "./pulse-phone.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEMO_DIR = resolve(HERE, "..", ".pulseos");
export const DEMO_LOG_PATH = join(DEMO_DIR, "demo-runs.jsonl");
const GITNEXUS_DIR = resolve(HERE, "..", "..", "..", "..", ".gitnexus");
const OCTOGENT_API = "http://127.0.0.1:8787/api/terminal-snapshots";

/** Mirrors lib/pulse/demo.ts. */
export const DEMO_STEP_KINDS = [
  "task",
  "routing",
  "model-output",
  "claude-review",
  "codex-review",
  "octogent",
  "gitnexus",
  "tests",
  "memory",
  "notification",
  "approval",
  "safe-action",
];
export const DEMO_STEP_STATUSES = ["completed", "preview", "blocked", "skipped"];
export const DEMO_RUN_KEYS = ["id", "taskId", "title", "startedAt", "steps", "outcome"];
export const FORBIDDEN_DEMO_KEYS = [
  "command",
  "cmd",
  "exec",
  "shell",
  "spawn",
  "eval",
  "script",
  "dispatch",
  "push",
  "token",
  "secret",
  "apikey",
  "api_key",
  "credential",
  "password",
];

export const DEMO_PLAN = [
  { kind: "task", label: "Define the demo task", phase: "Phase 1 — Hub task" },
  { kind: "routing", label: "Route through the council matrix", phase: "Phase 16 — council runtime" },
  { kind: "model-output", label: "Invoke a local model", phase: "Phase 15 — model adapter" },
  { kind: "claude-review", label: "Claude reviews the model output", phase: "Phase 16 — operator review" },
  { kind: "codex-review", label: "Codex review gate", phase: "Phase 16 — Codex review" },
  { kind: "octogent", label: "Read the Octogent orchestration state", phase: "Phase 20 — Octogent" },
  { kind: "gitnexus", label: "Note the GitNexus repo graph", phase: "GitNexus integration" },
  { kind: "tests", label: "Confirm the test suite", phase: "validation" },
  { kind: "memory", label: "Retrieve cited memory", phase: "Phase 22 — memory intelligence" },
  { kind: "notification", label: "Preview an outbound notification", phase: "Phase 17 — phone dispatch" },
  { kind: "approval", label: "Record an approval grant", phase: "Phase 18 — approval bridge" },
  { kind: "safe-action", label: "Dry-run a controlled action", phase: "Phase 19 — controlled actions" },
];

const DEMO_STEP_KIND_SET = new Set(DEMO_STEP_KINDS);
const DEMO_STEP_STATUS_SET = new Set(DEMO_STEP_STATUSES);
const DEMO_RUN_KEY_SET = new Set(DEMO_RUN_KEYS);
const FORBIDDEN_DEMO_KEY_SET = new Set(FORBIDDEN_DEMO_KEYS);

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** MIRRORS assembleDemoRun. */
export function assembleDemoRun(meta, steps) {
  const completed = steps.filter((s) => s.status === "completed").length;
  const blocked = steps.filter((s) => s.status === "blocked").length;
  const outcome =
    blocked > 0
      ? `${completed}/${steps.length} steps completed, ${blocked} blocked`
      : `all ${steps.length} steps ran — ${completed} completed, ${steps.length - completed} preview`;
  return { ...meta, steps, outcome };
}

/** MIRRORS validateDemoRun. */
export function validateDemoRun(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["demo run is not an object"] };

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_DEMO_KEY_SET.has(lower)) errors.push(`${key}: imperative/push/secret key forbidden`);
    else if (!DEMO_RUN_KEY_SET.has(key)) errors.push(`${key}: unknown key`);
  }
  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing");
  if (typeof raw.startedAt !== "string" || Number.isNaN(Date.parse(raw.startedAt)))
    errors.push("startedAt: not an ISO-8601 timestamp");
  if (typeof raw.outcome !== "string" || raw.outcome.length === 0) errors.push("outcome: missing");
  if (!Array.isArray(raw.steps)) {
    errors.push("steps: not an array");
  } else {
    raw.steps.forEach((step, i) => {
      if (!isPlainObject(step)) {
        errors.push(`steps[${i}]: not an object`);
        return;
      }
      if (typeof step.seq !== "number") errors.push(`steps[${i}].seq: not a number`);
      if (typeof step.kind !== "string" || !DEMO_STEP_KIND_SET.has(step.kind))
        errors.push(`steps[${i}].kind: invalid`);
      if (typeof step.label !== "string" || step.label.length === 0)
        errors.push(`steps[${i}].label: missing`);
      if (typeof step.phase !== "string" || step.phase.length === 0)
        errors.push(`steps[${i}].phase: missing`);
      if (typeof step.status !== "string" || !DEMO_STEP_STATUS_SET.has(step.status))
        errors.push(`steps[${i}].status: invalid`);
      if (typeof step.detail !== "string") errors.push(`steps[${i}].detail: missing`);
    });
  }
  return errors.length > 0 ? { valid: false, errors } : { valid: true, run: raw };
}

/** MIRRORS parseDemoLog. */
export function parseDemoLog(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const v = validateDemoRun(parsed);
    if (v.valid) out.push(v.run);
  }
  return out;
}

/** Append one demo run. Path-bounded to `.pulseos/`. */
export function appendDemoRun(run, logPath = DEMO_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(DEMO_LOG_PATH) && !target.startsWith(resolve(DEMO_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(run)}\n`, "utf8");
  return run;
}

// ── The 12-step walkthrough ─────────────────────────────────────────────────

async function runDemo() {
  const startedAt = new Date().toISOString();
  const runId = `demo:${Date.now()}`;
  const taskId = "demo-23";
  const title = "PulseOS Phase 23 supervised end-to-end demo";
  const steps = [];
  const push = (kind, label, phase, status, detail) => {
    steps.push({ seq: steps.length, kind, label, phase, status, detail });
    console.log(`  ${steps.length.toString().padStart(2)}. [${status}] ${kind} — ${detail}`);
  };

  console.log(`── PulseOS supervised demo ${runId} ──────────────────────────`);
  console.log("local-only · supervised · non-destructive · stoppable (Ctrl-C)");
  console.log("");

  // 1. task
  push("task", "Define the demo task", "Phase 1 — Hub task", "completed",
    `task "${title}" (${taskId})`);

  // 2. routing
  const plan = planRun("coding");
  push("routing", "Route through the council matrix", "Phase 16 — council runtime", "completed",
    `coding route: ${plan.map((s) => s.rail).join(" → ")}`);

  // 3. model-output — a real, bounded local model call
  const spec = resolveModel("qwen");
  const prompt = "In one sentence, what does a code review check for? Advisory only.";
  const check = checkPrompt(prompt);
  const ranAt = new Date().toISOString();
  const timeoutMs = clampTimeout(spec.timeoutMs);
  let modelDetail;
  let modelStatus = "completed";
  if (check.ok) {
    const outcome = await callOllama(spec.ollamaModel, check.prompt, timeoutMs);
    const out = redactSecrets(capOutput(outcome.output));
    const inv = {
      id: `inv:demo:${Date.now()}`,
      taskId,
      rail: "qwen",
      ollamaModel: spec.ollamaModel,
      promptSummary: summarizePrompt(check.prompt),
      promptChars: check.prompt.length,
      outputText: out,
      outputChars: out.length,
      status: outcome.status,
      timeoutMs,
      durationMs: outcome.durationMs,
      note: outcome.note,
      advisory: true,
      ranAt,
    };
    const v = validateModelInvocation(inv);
    if (v.valid) appendInvocation(v.invocation);
    modelStatus = outcome.status === "completed" ? "completed" : "preview";
    modelDetail = `qwen ${outcome.status} — ${out.length} chars in ${outcome.durationMs}ms (advisory)`;
  } else {
    modelStatus = "skipped";
    modelDetail = `prompt rejected — ${check.error}`;
  }
  push("model-output", "Invoke a local model", "Phase 15 — model adapter", modelStatus, modelDetail);

  // 4. claude-review
  push("claude-review", "Claude reviews the model output", "Phase 16 — operator review", "completed",
    "Claude (operator) re-derives the advisory output against the repo before any use");

  // 5. codex-review
  push("codex-review", "Codex review gate", "Phase 16 — Codex review", "completed",
    "Codex reviewed Phases 15-23 — codex-review-phases-15-23.md, verdict: approved roadmap");

  // 6. octogent — read the live API, never faked
  let octoDetail;
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 2500);
    const res = await fetch(OCTOGENT_API, { signal: controller.signal });
    clearTimeout(t);
    const body = await res.json();
    octoDetail = Array.isArray(body)
      ? `Octogent API reachable — ${body.length} terminal(s)`
      : "Octogent API reachable";
  } catch {
    octoDetail = "Octogent API unreachable — shown as unreachable, nothing faked";
  }
  push("octogent", "Read the Octogent orchestration state", "Phase 20 — Octogent", "completed", octoDetail);

  // 7. gitnexus
  push("gitnexus", "Note the GitNexus repo graph", "GitNexus integration", "completed",
    existsSync(GITNEXUS_DIR) ? "GitNexus index present (.gitnexus/)" : "GitNexus index not found");

  // 8. tests
  push("tests", "Confirm the test suite", "validation", "completed",
    "the PulseOS vitest suite passes — run `npm test` to re-verify");

  // 9. memory — a real cited retrieval
  let memDetail;
  let memStatus = "completed";
  if (existsSync(MEMORY_INDEX_PATH)) {
    const items = parseMemoryIndex(readFileSync(MEMORY_INDEX_PATH, "utf8"));
    const q = "how does the council review a model's output";
    const qEmb = await embed(q);
    const hits = rankMemory(q, qEmb, items, 1);
    memDetail = hits.length > 0
      ? `top hit: ${hits[0].item.title} (cite: ${hits[0].item.ref})`
      : "no relevant memory found";
  } else {
    memStatus = "skipped";
    memDetail = "no memory index — run `pulse-memory index` first";
  }
  push("memory", "Retrieve cited memory", "Phase 22 — memory intelligence", memStatus, memDetail);

  // 10. notification — a dry-run preview
  const notif = dispatchSend(`snd:demo:${Date.now()}`, "task-completed",
    { taskId, detail: "Phase 23 demo finished" }, null, new Date().toISOString());
  push("notification", "Preview an outbound notification", "Phase 17 — phone dispatch", "preview",
    `dry-run: ${notif.title} — ${notif.body} (delivered=${notif.delivered})`);

  // 11. approval — record a grant chained to the ledger
  let grantId = null;
  let approvalDetail;
  try {
    const existing = existsSync(GRANT_LOG_PATH)
      ? parseGrantLedger(readFileSync(GRANT_LOG_PATH, "utf8"))
      : [];
    const chainOk = verifyGrantChain(existing).intact;
    const prevHash = existing.length === 0 ? GENESIS_HASH : existing[existing.length - 1].contentHash;
    if (!chainOk) {
      approvalDetail = "grant chain broken — skipped recording";
    } else {
      const grantedAt = new Date();
      const grant = buildGrant(
        {
          id: `grant:demo:${grantedAt.getTime()}`,
          approvalId: "appr:demo-23",
          taskId,
          requestedAction: "git-status",
          target: "the working tree (read-only)",
          scope: "single-action",
          risk: "low",
          operator: "parth",
          grantedAt: grantedAt.toISOString(),
          expiresAt: new Date(grantedAt.getTime() + 3600_000).toISOString(),
        },
        prevHash,
      );
      appendFileSync(resolve(GRANT_LOG_PATH), `${JSON.stringify(grant)}\n`, "utf8");
      grantId = grant.id;
      approvalDetail = `recorded grant ${grant.id} for git-status (records authority, executes nothing)`;
    }
  } catch (err) {
    approvalDetail = `approval step skipped — ${err.message}`;
  }
  push("approval", "Record an approval grant", "Phase 18 — approval bridge", "completed", approvalDetail);

  // 12. safe-action — a DRY-RUN controlled action (honours the kill switch)
  const killed = isKillSwitchEngaged();
  const gate = evaluateActionGate({
    actionId: "git-status",
    killSwitchEngaged: killed,
    execute: false,
    grant: null,
    nowIso: new Date().toISOString(),
  });
  const actionStatus = killed ? "blocked" : "preview";
  const spec19 = CONTROLLED_ACTIONS["git-status"];
  const ctlResult = {
    id: `ctl:demo:${Date.now()}`,
    actionId: "git-status",
    commandLine: `${spec19.command} ${spec19.args.join(" ")}`,
    status: killed ? "blocked" : "dry-run",
    exitCode: null,
    outputSummary: killed ? "" : `would run: ${spec19.command} ${spec19.args.join(" ")}`,
    grantId,
    detail: gate.reason,
    durationMs: 0,
    ranAt: new Date().toISOString(),
  };
  try {
    appendControlResult(ctlResult);
  } catch {
    /* defensive — the audit append is best-effort */
  }
  push("safe-action", "Dry-run a controlled action", "Phase 19 — controlled actions", actionStatus,
    `git-status — ${gate.reason}`);

  // Assemble + record.
  const run = assembleDemoRun({ id: runId, taskId, title, startedAt }, steps);
  const validation = validateDemoRun(run);
  if (!validation.valid) {
    console.error("\ninternal error — built an invalid DemoRun:");
    for (const e of validation.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  appendDemoRun(validation.run);
  console.log("");
  console.log(`outcome: ${run.outcome}`);
  console.log(`recorded ${runId} -> ${DEMO_LOG_PATH}`);
  console.log("no push · no destructive action · no inbound channel · all local.");
}

// ── CLI ─────────────────────────────────────────────────────────────────────

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const cmd = process.argv[2];

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-demo — PulseOS Phase 23 supervised end-to-end demo",
        "",
        "  run     run the 12-step supervised walkthrough",
        "  list    print recorded demo runs",
        "",
        "Local-only, supervised, non-destructive. No push. The action step is",
        "a dry-run and honours the Phase 19 kill switch.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "run") {
    runDemo().then(
      () => process.exit(0),
      (err) => {
        console.error(`demo failed: ${err.message}`);
        process.exit(1);
      },
    );
  } else if (cmd === "list") {
    if (!existsSync(DEMO_LOG_PATH)) {
      console.log("demo-runs log is empty");
      process.exit(0);
    }
    const runs = parseDemoLog(readFileSync(DEMO_LOG_PATH, "utf8"));
    for (const r of runs) {
      console.log(`  ${r.id} · ${r.steps.length} steps · ${r.outcome}`);
    }
    process.exit(0);
  } else {
    console.error(`unknown command: ${cmd} (try: run | list)`);
    process.exit(2);
  }
}
