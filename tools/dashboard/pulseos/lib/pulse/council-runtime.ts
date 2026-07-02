/**
 * PulseOS — Phase 16: the AI Council runtime.
 *
 * Phase 14 gave PulseOS a record-and-display `CouncilRun`. Phase 15 gave it a
 * bounded local-model adapter. Phase 16 connects them: a real **council
 * executor** that takes a task, walks the routing matrix, invokes the local
 * model steps for real (via the Phase 15 adapter, in the CLI), and assembles an
 * **in-progress** `CouncilRun` for the operator to review and finalize.
 *
 * This module is the pure half — the planning logic:
 *
 *   - `COUNCIL_ROLES` — the fixed role of each of the 13 council rails.
 *   - `railExecutionMode` — how a rail's step runs: `local-auto` (the 4 Ollama
 *     adapter rails — invoked for real), `operator-review` (Claude / Codex — the
 *     operator performs these; nothing is auto-dispatched), `web-gated` (the
 *     Tier-3 web rails — recorded `pending`, never called), or `infra`.
 *   - `planRun` — expand a task kind's routing matrix into an ordered plan.
 *   - `assembleCouncilRun` — build an in-progress `CouncilRun` from the plan and
 *     the executed/pending turns. It is `in-progress`, NEVER `finalized`:
 *     finalization needs Claude + Codex review metadata, which only the operator
 *     supplies via `pulse-council record`.
 *
 * Hard boundaries — by construction, not by configuration:
 *   - The executor invokes models; it makes **no autonomous repo edit**, runs
 *     no shell, and dispatches no Claude/Codex step — those stay operator work.
 *   - A model turn's `outputSummary` is advisory until reviewed. The executor
 *     can never produce a `finalized` run — the Claude + Codex trust boundary is
 *     unreachable without the operator.
 *   - This module imports nothing from `approvals`, `actions`, or
 *     `action-gateway`: a council run can never become an approval or action.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-phases-15-23.md (Codex boundary —
 * "model calls may only produce advisory CouncilRun records; no model output
 * becomes an approval or action").
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import {
  COUNCIL_RAILS,
  ROUTING_MATRIX,
  type CouncilModelTurn,
  type CouncilRail,
  type CouncilRun,
  type CouncilStage,
  type CouncilTaskKind,
} from "./council";
import { isAdapterRail } from "./model-adapter";

// ── Council roles ───────────────────────────────────────────────────────────

/**
 * The fixed role of each of the 13 council rails — the "Roles" the operator's
 * Phase 16 brief names. Descriptive metadata: a role labels a rail; it grants
 * nothing and dispatches nothing.
 */
export const COUNCIL_ROLES: Record<CouncilRail, string> = {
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

// ── Rail execution modes ────────────────────────────────────────────────────

/**
 * How a council rail's routing step runs:
 *  - `local-auto`      — a local Ollama adapter rail; the executor invokes it.
 *  - `operator-review` — Claude / Codex; the operator performs the step. The
 *                        executor records a `pending` turn — it dispatches
 *                        nothing and makes no repo edit.
 *  - `web-gated`       — a Tier-3 web rail; recorded `pending`, never called.
 *  - `infra`           — GitNexus / Obsidian / Nomic / Phone; recorded `pending`
 *                        as a context/notification step.
 */
export type RailExecutionMode = "local-auto" | "operator-review" | "web-gated" | "infra";

const OPERATOR_RAILS: ReadonlySet<string> = new Set(["claude", "codex"]);
const WEB_RAILS: ReadonlySet<string> = new Set(["chatgpt", "gemini", "grok", "glm"]);

/** The execution mode of a council rail — which lane its step runs on. */
export function railExecutionMode(rail: CouncilRail): RailExecutionMode {
  if (isAdapterRail(rail)) return "local-auto";
  if (OPERATOR_RAILS.has(rail)) return "operator-review";
  if (WEB_RAILS.has(rail)) return "web-gated";
  return "infra";
}

/** Whether a step's representative rail can be invoked for real by the executor. */
export function isAutoInvokable(rail: CouncilRail): boolean {
  return railExecutionMode(rail) === "local-auto";
}

// ── Run planning ────────────────────────────────────────────────────────────

/** One planned council step — derived from the routing matrix. */
export interface CouncilStepPlan {
  /** 0-based position in the routing path. */
  stepIndex: number;
  /** The representative rail for this step — the first of the step's rails. */
  rail: CouncilRail;
  /** Other acceptable rails for the step (alternatives). */
  alternativeRails: CouncilRail[];
  role: string;
  stage: CouncilStage;
  mode: RailExecutionMode;
}

/**
 * Plan a council run: expand a task kind's routing path into an ordered list of
 * `CouncilStepPlan`s. Pure — it reads `ROUTING_MATRIX` (declarative metadata)
 * and dispatches nothing. The representative rail of a multi-rail step is its
 * first rail; the rest are recorded as alternatives.
 */
export function planRun(kind: CouncilTaskKind): CouncilStepPlan[] {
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

/** Counts of how a planned run splits across the execution modes. */
export interface RunPlanSummary {
  total: number;
  localAuto: number;
  operatorReview: number;
  webGated: number;
  infra: number;
}

/** Summarize a plan — how many steps run on each lane. Pure. */
export function summarizePlan(plan: CouncilStepPlan[]): RunPlanSummary {
  const summary: RunPlanSummary = {
    total: plan.length,
    localAuto: 0,
    operatorReview: 0,
    webGated: 0,
    infra: 0,
  };
  for (const step of plan) {
    if (step.mode === "local-auto") summary.localAuto++;
    else if (step.mode === "operator-review") summary.operatorReview++;
    else if (step.mode === "web-gated") summary.webGated++;
    else summary.infra++;
  }
  return summary;
}

// ── Run assembly ────────────────────────────────────────────────────────────

/** The metadata an executor supplies when assembling a run. */
export interface CouncilRunMeta {
  id: string;
  taskId: string;
  kind: CouncilTaskKind;
  title: string;
  /** ISO-8601 — when the run was requested. */
  requestedAt: string;
}

/**
 * Assemble an **in-progress** `CouncilRun` from the run metadata and the turns
 * the executor produced. Pure.
 *
 * The result is never `finalized`: `status` is `requested` (no turns) or
 * `in-progress`, `codexVerdict` is `pending`, and `finalDecision` is empty.
 * Finalizing requires the Claude + Codex review metadata that only the operator
 * records — the executor cannot reach the trust boundary on its own.
 */
export function assembleCouncilRun(
  meta: CouncilRunMeta,
  turns: CouncilModelTurn[],
): CouncilRun {
  return {
    id: meta.id,
    taskId: meta.taskId,
    kind: meta.kind,
    title: meta.title,
    requestedAt: meta.requestedAt,
    status: turns.length === 0 ? "requested" : "in-progress",
    turns,
    codexVerdict: "pending",
    finalDecision: "",
    feedbackNotes: "",
  };
}

/**
 * The review steps an operator still owes on a run — every turn that is
 * `pending` (not yet reviewed). Pure — it reports what is outstanding; it
 * triggers nothing. An empty list does NOT mean the run can be finalized:
 * `validateCouncilRun` still enforces the Claude + Codex finalization gate.
 */
export function pendingReviewSteps(run: CouncilRun): CouncilModelTurn[] {
  return run.turns.filter((t) => t.verdict === "pending");
}

/** A one-line, human-readable summary of a run's state. Pure. */
export function summarizeRun(run: CouncilRun): string {
  const reviewed = run.turns.filter((t) => t.verdict !== "pending").length;
  return (
    `${run.kind} · ${run.status} · ${run.turns.length} turns ` +
    `(${reviewed} reviewed) · codex:${run.codexVerdict}`
  );
}

// A compile-time guarantee that COUNCIL_ROLES covers every rail.
const _ROLE_COVERAGE: Record<CouncilRail, string> = COUNCIL_ROLES;
void _ROLE_COVERAGE;
void COUNCIL_RAILS;
