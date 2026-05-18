/**
 * PulseOS — Phase 23: the supervised end-to-end demo (the pure half).
 *
 * Phase 23 is one safe, supervised, local-only walkthrough that exercises every
 * capability built in Phases 15–22, in order. This module is the pure half —
 * the `DemoStep` / `DemoRun` shapes, the canonical 12-step plan, assembly, and
 * validation. The orchestration is in `scripts/pulse-demo.mjs`.
 *
 * The demo is, by construction:
 *   - **local-only** — every step is a local read or a local model call;
 *   - **supervised** — the operator runs `pulse-demo`; it is a sequential
 *     script, stoppable with Ctrl-C, and it honours the Phase 19 kill switch;
 *   - **non-destructive** — its action step is a dry-run controlled action; it
 *     pushes nothing, deletes nothing, and writes only append-only `.pulseos`
 *     records.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "demo must be local-only, supervised, non-public, and stoppable; no push").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

// ── Demo steps ──────────────────────────────────────────────────────────────

/** The 12 ordered demo step kinds — one per stage of the end-to-end flow. */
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
] as const;
export type DemoStepKind = (typeof DEMO_STEP_KINDS)[number];

/**
 * A step's outcome:
 *  - `completed` — the step ran and produced a real result.
 *  - `preview`   — the step was a dry-run / preview (e.g. the notification).
 *  - `blocked`   — the step was blocked (e.g. the kill switch was engaged).
 *  - `skipped`   — the step was not run.
 */
export const DEMO_STEP_STATUSES = ["completed", "preview", "blocked", "skipped"] as const;
export type DemoStepStatus = (typeof DEMO_STEP_STATUSES)[number];

/** One demo step's static plan entry — kind, label, the phase it exercises. */
export interface DemoStepPlan {
  kind: DemoStepKind;
  label: string;
  phase: string;
}

/** The canonical 12-step demo plan — the exact order Phase 23 walks. */
export const DEMO_PLAN: DemoStepPlan[] = [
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

// ── The demo run record ─────────────────────────────────────────────────────

/** One executed demo step. */
export interface DemoStep {
  seq: number;
  kind: DemoStepKind;
  label: string;
  phase: string;
  status: DemoStepStatus;
  /** An honest account of what the step did. */
  detail: string;
}

/**
 * One supervised demo run — an append-only record of a 12-step walkthrough. A
 * SEPARATE local shape — never a `PulseEvent`, `ApprovalIntent`, or
 * `ActionRequest`.
 */
export interface DemoRun {
  id: string;
  taskId: string;
  title: string;
  /** ISO-8601 — when the demo started. */
  startedAt: string;
  steps: DemoStep[];
  /** An honest one-line outcome. */
  outcome: string;
}

/** The exact set of allowed `DemoRun` keys. */
export const DEMO_RUN_KEYS = ["id", "taskId", "title", "startedAt", "steps", "outcome"] as const;

/** Imperative/secret keys a demo record must never carry. */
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
] as const;

const DEMO_STEP_KIND_SET: ReadonlySet<string> = new Set(DEMO_STEP_KINDS);
const DEMO_STEP_STATUS_SET: ReadonlySet<string> = new Set(DEMO_STEP_STATUSES);
const DEMO_RUN_KEY_SET: ReadonlySet<string> = new Set(DEMO_RUN_KEYS);
const FORBIDDEN_DEMO_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_DEMO_KEYS);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

// ── Assembly ────────────────────────────────────────────────────────────────

/** The metadata an orchestrator supplies when assembling a demo run. */
export interface DemoRunMeta {
  id: string;
  taskId: string;
  title: string;
  startedAt: string;
}

/**
 * Assemble a `DemoRun` from the metadata and the executed steps. Pure — it
 * derives an honest `outcome` line from the step statuses.
 */
export function assembleDemoRun(meta: DemoRunMeta, steps: DemoStep[]): DemoRun {
  const completed = steps.filter((s) => s.status === "completed").length;
  const blocked = steps.filter((s) => s.status === "blocked").length;
  const outcome =
    blocked > 0
      ? `${completed}/${steps.length} steps completed, ${blocked} blocked`
      : `all ${steps.length} steps ran — ${completed} completed, ${steps.length - completed} preview`;
  return { ...meta, steps, outcome };
}

// ── Validation ──────────────────────────────────────────────────────────────

export type DemoRunValidation =
  | { valid: true; run: DemoRun }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `DemoRun`: shape, the forbidden-key guard (which
 * includes `push`), and per-step kind/status checks.
 */
export function validateDemoRun(raw: unknown): DemoRunValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["demo run is not an object"] };
  }

  for (const key of Object.keys(raw)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_DEMO_KEY_SET.has(lower)) {
      errors.push(`${key}: imperative/push/secret key forbidden — a demo run is a record, never an instruction`);
    } else if (!DEMO_RUN_KEY_SET.has(key)) {
      errors.push(`${key}: unknown key — only the 6 DemoRun fields are allowed`);
    }
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) errors.push("id: missing or empty");
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) errors.push("taskId: missing or empty");
  if (typeof raw.title !== "string" || raw.title.length === 0) errors.push("title: missing or empty");
  if (typeof raw.startedAt !== "string" || Number.isNaN(Date.parse(raw.startedAt as string))) {
    errors.push("startedAt: missing or not an ISO-8601 timestamp");
  }
  if (typeof raw.outcome !== "string" || raw.outcome.length === 0) {
    errors.push("outcome: missing or empty");
  }
  if (!Array.isArray(raw.steps)) {
    errors.push("steps: missing or not an array");
  } else {
    raw.steps.forEach((step, i) => {
      if (!isPlainObject(step)) {
        errors.push(`steps[${i}]: not an object`);
        return;
      }
      if (typeof step.seq !== "number") errors.push(`steps[${i}].seq: not a number`);
      if (typeof step.kind !== "string" || !DEMO_STEP_KIND_SET.has(step.kind)) {
        errors.push(`steps[${i}].kind: not one of the 12 demo step kinds`);
      }
      if (typeof step.label !== "string" || step.label.length === 0) {
        errors.push(`steps[${i}].label: missing or empty`);
      }
      if (typeof step.phase !== "string" || step.phase.length === 0) {
        errors.push(`steps[${i}].phase: missing or empty`);
      }
      if (typeof step.status !== "string" || !DEMO_STEP_STATUS_SET.has(step.status)) {
        errors.push(`steps[${i}].status: not one of completed/preview/blocked/skipped`);
      }
      if (typeof step.detail !== "string") errors.push(`steps[${i}].detail: missing`);
    });
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, run: raw as unknown as DemoRun };
}

/** Parse the JSONL demo log (`.pulseos/demo-runs.jsonl`). Lenient, read-only. Pure. */
export function parseDemoLog(text: string): DemoRun[] {
  const out: DemoRun[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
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
