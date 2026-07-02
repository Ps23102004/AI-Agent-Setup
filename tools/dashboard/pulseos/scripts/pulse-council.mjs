/**
 * pulse-council — PulseOS Phase 14: the AI Council runtime CLI.
 *
 * Three commands, all manual and operator-invoked:
 *   - `route`   — print the declared routing matrix for a task kind. Read-only.
 *   - `record`  — validate a CouncilRun JSON file and append it to
 *                 `.pulseos/council-log.jsonl`. The append is path-bounded.
 *   - `list`    — print the recorded council runs. Read-only.
 *
 * It NEVER:
 *   - calls a model, opens a network connection, or runs an SDK client;
 *   - runs a shell command, spawns a process, or opens a PTY;
 *   - routes work, dispatches a turn, or acts on a `retryRecommended` flag;
 *   - writes any file outside `.pulseos/`.
 *
 * A `CouncilRun` is an append-only OBSERVABILITY record — it describes a
 * multi-model deliberation that already happened. The council logic here
 * MIRRORS lib/pulse/council.ts; the parity test (pulse-council.test.ts) fails
 * CI on drift. PulseOS itself never calls this — only the operator does.
 *
 * Usage:
 *   node scripts/pulse-council.mjs route  --kind coding|quick-coding|debugging|research|planning|synthesis|summarization|memory|repo
 *   node scripts/pulse-council.mjs record --file <path-to-council-run.json>
 *   node scripts/pulse-council.mjs list
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));

export const COUNCIL_DIR = resolve(HERE, "..", ".pulseos");
export const COUNCIL_LOG_PATH = join(COUNCIL_DIR, "council-log.jsonl");

/** Mirrors COUNCIL_RAILS in lib/pulse/council.ts. */
export const COUNCIL_RAILS = [
  "codex",
  "claude",
  "chatgpt",
  "gemini",
  "grok",
  "glm",
  "qwen",
  "deepseek",
  "gemma",
  "gptoss",
  "nomic",
  "gitnexus",
  "obsidian",
  "phone",
];

/** Mirrors COUNCIL_EVENT_TYPES in lib/pulse/council.ts. */
export const COUNCIL_EVENT_TYPES = [
  "council.requested",
  "council.model.started",
  "council.model.responded",
  "council.model.reviewed",
  "council.feedback.generated",
  "council.finalized",
];

/** Mirrors COUNCIL_TASK_KINDS in lib/pulse/council.ts. */
export const COUNCIL_TASK_KINDS = [
  "coding",
  "quick-coding",
  "debugging",
  "research",
  "planning",
  "synthesis",
  "summarization",
  "memory",
  "repo",
];

/** Mirrors COUNCIL_RUN_STATUSES / CODEX_VERDICTS / TURN_VERDICTS. */
export const COUNCIL_RUN_STATUSES = ["requested", "in-progress", "finalized"];
export const CODEX_VERDICTS = ["approved", "blocked", "pending"];
export const TURN_VERDICTS = ["accepted", "rejected", "improved", "pending"];

/** Mirrors ROUTING_MATRIX in lib/pulse/council.ts. */
export const ROUTING_MATRIX = {
  coding: [
    { rails: ["qwen"], role: "Draft the coding solution", stage: "draft" },
    { rails: ["claude"], role: "Execute the verified change", stage: "execute" },
    { rails: ["codex"], role: "Final review", stage: "review" },
  ],
  "quick-coding": [
    { rails: ["qwen"], role: "Draft a small / fast code change", stage: "draft" },
    { rails: ["claude"], role: "Verify and finish the change", stage: "execute" },
  ],
  debugging: [
    { rails: ["deepseek", "gptoss"], role: "Critique the failure and reasoning", stage: "analysis" },
    { rails: ["claude"], role: "Apply the fix", stage: "execute" },
    { rails: ["codex"], role: "Final review", stage: "review" },
  ],
  research: [
    { rails: ["gemini", "grok", "chatgpt"], role: "Research and synthesize sources", stage: "research" },
    { rails: ["claude", "codex"], role: "Review the synthesis", stage: "review" },
  ],
  planning: [
    { rails: ["chatgpt", "codex"], role: "Synthesize the plan", stage: "synthesis" },
    { rails: ["claude"], role: "Execute the plan", stage: "execute" },
  ],
  synthesis: [
    { rails: ["gemma", "gptoss"], role: "Draft the reasoning / synthesis", stage: "synthesis" },
    { rails: ["claude", "codex"], role: "Review the synthesis", stage: "review" },
  ],
  summarization: [
    { rails: ["gemma"], role: "Draft the summary", stage: "summarize" },
    { rails: ["claude"], role: "Clean up and verify", stage: "cleanup" },
  ],
  memory: [
    { rails: ["nomic"], role: "Embed and search local memory", stage: "analysis" },
    { rails: ["obsidian"], role: "Resolve against the durable memory", stage: "analysis" },
  ],
  repo: [
    { rails: ["gitnexus"], role: "Repo graph and impact analysis", stage: "analysis" },
    { rails: ["qwen"], role: "Draft the change", stage: "draft" },
    { rails: ["claude"], role: "Execute the change", stage: "execute" },
    { rails: ["codex"], role: "Final review", stage: "review" },
  ],
};

/** The routing path for a task kind — MIRRORS `routeFor`. */
export function routeFor(kind) {
  return ROUTING_MATRIX[kind];
}

/** Mirrors FORBIDDEN_COUNCIL_KEYS in lib/pulse/council.ts. */
export const FORBIDDEN_COUNCIL_KEYS = [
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

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function forbiddenKeysIn(obj, label) {
  const errors = [];
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_COUNCIL_KEYS.includes(key.toLowerCase())) {
      errors.push(
        `${label}.${key}: imperative/dispatch/authority key forbidden — a council record describes, never instructs`,
      );
    }
  }
  return errors;
}

/** Validate a raw value as a CouncilRun. MIRRORS `validateCouncilRun`. */
export function validateCouncilRun(raw) {
  const errors = [];
  if (!isPlainObject(raw)) return { valid: false, errors: ["council run is not an object"] };

  errors.push(...forbiddenKeysIn(raw, "run"));

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing");
  if (typeof raw.kind !== "string" || !COUNCIL_TASK_KINDS.includes(raw.kind))
    errors.push("kind: not one of the 9 council task kinds");
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing");
  if (typeof raw.requestedAt !== "string" || Number.isNaN(Date.parse(raw.requestedAt)))
    errors.push("requestedAt: not an ISO-8601 timestamp");
  if (typeof raw.status !== "string" || !COUNCIL_RUN_STATUSES.includes(raw.status))
    errors.push("status: not requested/in-progress/finalized");
  if (typeof raw.codexVerdict !== "string" || !CODEX_VERDICTS.includes(raw.codexVerdict))
    errors.push("codexVerdict: not approved/blocked/pending");
  if (typeof raw.finalDecision !== "string") errors.push("finalDecision: missing");
  if (typeof raw.feedbackNotes !== "string") errors.push("feedbackNotes: missing");

  if (!Array.isArray(raw.turns)) {
    errors.push("turns: missing or not an array");
  } else {
    raw.turns.forEach((turn, i) => {
      if (!isPlainObject(turn)) {
        errors.push(`turns[${i}]: not an object`);
        return;
      }
      errors.push(...forbiddenKeysIn(turn, `turns[${i}]`));
      if (typeof turn.rail !== "string" || !COUNCIL_RAILS.includes(turn.rail))
        errors.push(`turns[${i}].rail: not one of the 14 council rails`);
      if (typeof turn.role !== "string" || turn.role.length === 0)
        errors.push(`turns[${i}].role: missing`);
      if (typeof turn.outputSummary !== "string" || turn.outputSummary.length === 0)
        errors.push(`turns[${i}].outputSummary: missing`);
      if (typeof turn.verdict !== "string" || !TURN_VERDICTS.includes(turn.verdict))
        errors.push(`turns[${i}].verdict: not accepted/rejected/improved/pending`);
      if (
        turn.reviewedBy !== null &&
        (typeof turn.reviewedBy !== "string" || !COUNCIL_RAILS.includes(turn.reviewedBy))
      )
        errors.push(`turns[${i}].reviewedBy: not a council rail or null`);
    });
  }

  if (raw.status === "finalized") {
    if (raw.codexVerdict === "pending")
      errors.push(
        "finalized run: codexVerdict is still 'pending' — Codex review metadata is required to finalize",
      );
    if (typeof raw.finalDecision !== "string" || raw.finalDecision.length === 0)
      errors.push("finalized run: finalDecision must be a non-empty string");
    if (Array.isArray(raw.turns)) {
      const reviewed = raw.turns.some(
        (t) =>
          isPlainObject(t) &&
          (t.reviewedBy === "claude" || t.reviewedBy === "codex") &&
          typeof t.verdict === "string" &&
          t.verdict !== "pending",
      );
      if (!reviewed)
        errors.push(
          "finalized run: no turn was reviewed by claude or codex — the review trust boundary is unrecorded",
        );
    }
  }

  return errors.length > 0 ? { valid: false, errors } : { valid: true, run: raw };
}

/** Parse the JSONL council log, keeping valid runs only. MIRRORS `parseCouncilLog`. */
export function parseCouncilLog(text) {
  const runs = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    const validation = validateCouncilRun(parsed);
    if (validation.valid) runs.push(validation.run);
  }
  return runs;
}

/** Append one CouncilRun to the log. Path-bounded to `.pulseos/`. */
export function appendCouncilRun(run, logPath = COUNCIL_LOG_PATH) {
  const target = resolve(logPath);
  if (target !== resolve(COUNCIL_LOG_PATH) && !target.startsWith(resolve(COUNCIL_DIR) + sep)) {
    throw new Error(`refused: ${target} is outside the allowed .pulseos/ dir`);
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify(run)}\n`, "utf8");
  return run;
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

if (resolve(process.argv[1] ?? "") === resolve(fileURLToPath(import.meta.url))) {
  const [cmd, ...rest] = process.argv.slice(2);
  const flags = parseFlags(rest);

  if (!cmd || cmd === "--help" || cmd === "-h") {
    console.log(
      [
        "pulse-council — PulseOS Phase 14 AI Council runtime CLI",
        "",
        "  route  --kind <kind>     print the declared routing matrix for a task kind",
        "  record --file <path>     validate a CouncilRun JSON file + append it to the log",
        "  list                     print the recorded council runs",
        "",
        `kinds: ${COUNCIL_TASK_KINDS.join(" | ")}`,
        "Records observability only — calls no model, routes no work, runs nothing.",
      ].join("\n"),
    );
    process.exit(0);
  }

  if (cmd === "route") {
    const kind = flags.kind;
    if (!kind || !COUNCIL_TASK_KINDS.includes(kind)) {
      console.error(`--kind must be one of: ${COUNCIL_TASK_KINDS.join(", ")}`);
      process.exit(2);
    }
    console.log(`── routing matrix · ${kind} ──────────────────────────────────`);
    routeFor(kind).forEach((step, i) => {
      console.log(`  ${i + 1}. [${step.stage}] ${step.role}`);
      console.log(`     rails: ${step.rails.join(" / ")}`);
    });
    console.log("");
    console.log("Declarative metadata — the expected review order. Dispatches nothing.");
    process.exit(0);
  }

  if (cmd === "record") {
    if (!flags.file || flags.file === "true") {
      console.error("record needs --file <path-to-council-run.json>");
      process.exit(2);
    }
    let parsed;
    try {
      parsed = JSON.parse(readFileSync(resolve(flags.file), "utf8"));
    } catch (err) {
      console.error(`could not read/parse ${flags.file}: ${err.message}`);
      process.exit(1);
    }
    const validation = validateCouncilRun(parsed);
    if (!validation.valid) {
      console.error("invalid CouncilRun — not recorded:");
      for (const e of validation.errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    try {
      appendCouncilRun(validation.run);
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
    console.log(`recorded council run ${validation.run.id} -> ${COUNCIL_LOG_PATH}`);
    process.exit(0);
  }

  if (cmd === "list") {
    if (!existsSync(COUNCIL_LOG_PATH)) {
      console.log("council log is empty");
      process.exit(0);
    }
    const runs = parseCouncilLog(readFileSync(COUNCIL_LOG_PATH, "utf8"));
    if (runs.length === 0) {
      console.log("council log has no valid runs");
      process.exit(0);
    }
    for (const r of runs) {
      console.log(`  [${r.status}] ${r.id} · ${r.kind} · codex:${r.codexVerdict}`);
      console.log(`      ${r.title} (${r.turns.length} turns)`);
    }
    process.exit(0);
  }

  console.error(`unknown command: ${cmd} (try: route | record | list)`);
  process.exit(2);
}
