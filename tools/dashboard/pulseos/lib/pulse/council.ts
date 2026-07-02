/**
 * PulseOS — Phase 14: the AI Council runtime prototype.
 *
 * Phase 14 gives PulseOS a *record-and-display* model for an AI Council run —
 * the multi-model workflow where a task is drafted by one model, executed by
 * Claude, and reviewed by Codex. It is a VISIBILITY prototype, not an executor.
 *
 * What this module is — by construction, not by configuration:
 *
 *   - A `CouncilRun` is an append-only OBSERVABILITY record. It describes what
 *     a council run *did*; it never instructs a model to do anything.
 *   - The 6 `COUNCIL_EVENT_TYPES` are a SEPARATE vocabulary from the 15-type
 *     `PulseEvent` schema. A council event is never a `PulseEvent`; a council
 *     record never enters the event log. `schema.ts` is unchanged.
 *   - The `ROUTING_MATRIX` is DECLARATIVE METADATA — a taxonomy of the expected
 *     review order. It is a plain data object; it dispatches nothing.
 *   - A model's `outputSummary` is ADVISORY until reviewed. A run cannot be
 *     `finalized` without review metadata (`validateCouncilRun` enforces it):
 *     Claude + Codex review is the trust boundary.
 *   - `retryRecommended` on a `LocalModelFeedback` is a NOTE, never an
 *     instruction — nothing in this module acts on it.
 *
 * What this module is NOT, and cannot become here:
 *   - It calls no model. No SDK client, no `fetch`, no Ollama call, no CLI.
 *   - It runs nothing. No shell, no `spawn`, no PTY, no scheduler, no loop.
 *   - It cannot feed the Phase 11–12 action gateway: it imports nothing from
 *     `actions`, `action-gateway`, or `approvals`. A council record can never
 *     become an `ApprovalIntent` or an `ActionRequest`.
 *
 * Reviewed: docs/ai-os/pulseos/codex-review-ai-council-runtime.md,
 * docs/ai-os/pulseos/28-phase-14-ai-council-runtime.md.
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

// ── Council rails ───────────────────────────────────────────────────────────

/**
 * The 14 council rails — the participants a council run may consult. This is a
 * SEPARATE vocabulary from the 9 `PULSE_RAILS` in `schema.ts`: a council rail
 * is a model/tool in the deliberation, not a PulseOS workflow lane.
 */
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
] as const;
export type CouncilRail = (typeof COUNCIL_RAILS)[number];

/**
 * The local-model rails the feedback loop tracks — the local models that
 * produce reviewable deliberation output. `nomic` is a local rail too, but it
 * produces embeddings (not reviewable text), so the feedback loop excludes it.
 */
export const LOCAL_RAILS = ["qwen", "deepseek", "gemma", "gptoss"] as const;
export type LocalRail = (typeof LOCAL_RAILS)[number];

/** A rail's tier in the council. */
export type CouncilTier = "tier-1" | "tier-2" | "tier-3-web" | "tier-4-local" | "infra";

/**
 * A rail's availability — an honest, audited fact (2026-05-18):
 *  - `available`        — usable now (CLI or tool present).
 *  - `local-available`  — an installed local Ollama model.
 *  - `env-configured`   — the provider's API key is set in the environment;
 *                         configured, but PulseOS wires/authorizes no live call.
 *  - `planned`          — not usable yet (no API key, or not installed).
 */
export type RailAvailability =
  | "available"
  | "local-available"
  | "env-configured"
  | "planned";

/** One rail's council metadata — descriptive only, dispatches nothing. */
export interface CouncilRailInfo {
  rail: CouncilRail;
  tier: CouncilTier;
  role: string;
  availability: RailAvailability;
  note: string;
}

/**
 * The council rail registry — descriptive metadata. Availability reflects the
 * audited 2026-05-18 environment: Codex/Claude/GitNexus/Obsidian are usable;
 * seven local Ollama models are installed (Qwen ×2, DeepSeek, Gemma ×2,
 * GPT-OSS, Nomic-embed), so the qwen/deepseek/gemma/gptoss/nomic rails are
 * `local-available`; the ChatGPT/Gemini/Grok API keys are now set, so those
 * rails are `env-configured`. PulseOS still never calls any of these — the
 * registry exists so the Observer can state the posture plainly, and a live
 * web/API call stays Codex- and Parth-gated.
 */
export const COUNCIL_RAIL_INFO: Record<CouncilRail, CouncilRailInfo> = {
  codex: {
    rail: "codex",
    tier: "tier-1",
    role: "Planner · manager · final reviewer",
    availability: "available",
    note: "Codex CLI present and authenticated — the final review gate.",
  },
  claude: {
    rail: "claude",
    tier: "tier-2",
    role: "Executor · operator",
    availability: "available",
    note: "Claude Code is the operator that builds and verifies the work.",
  },
  chatgpt: {
    rail: "chatgpt",
    tier: "tier-3-web",
    role: "Web strategy · synthesis",
    availability: "env-configured",
    note: "OPENAI_API_KEY is set — env-configured. PulseOS makes no live call; a real OpenAI request stays Codex- and Parth-gated.",
  },
  gemini: {
    rail: "gemini",
    tier: "tier-3-web",
    role: "Deep research · long context",
    availability: "env-configured",
    note: "GEMINI_API_KEY is set — env-configured. PulseOS makes no live call; a real Gemini request stays Codex- and Parth-gated.",
  },
  grok: {
    rail: "grok",
    tier: "tier-3-web",
    role: "Critic · trend / alternative reasoning",
    availability: "env-configured",
    note: "XAI_API_KEY is set — env-configured. PulseOS makes no live call; a real Grok request stays Codex- and Parth-gated.",
  },
  glm: {
    rail: "glm",
    tier: "tier-3-web",
    role: "General reasoning · synthesis",
    availability: "planned",
    note: "Newly registered (2026-07-02) — no GLM_API_KEY convention existed in this repo before now, and none is set. PulseOS makes no live call regardless.",
  },
  qwen: {
    rail: "qwen",
    tier: "tier-4-local",
    role: "Coding drafts · refactors",
    availability: "local-available",
    note: "Ollama models qwen3-coder:30b (main coding draft) and qwen2.5-coder:14b (faster code helper) are installed.",
  },
  deepseek: {
    rail: "deepseek",
    tier: "tier-4-local",
    role: "Debugging · reasoning critic",
    availability: "local-available",
    note: "Ollama model deepseek-r1:14b is installed.",
  },
  gemma: {
    rail: "gemma",
    tier: "tier-4-local",
    role: "Summarizer · local synthesis · lightweight fallback",
    availability: "local-available",
    note: "Ollama models gemma4:26b (summarizer / fallback) and gemma4:31b (stronger local synthesis) are installed.",
  },
  gptoss: {
    rail: "gptoss",
    tier: "tier-4-local",
    role: "Local reasoning · agent helper",
    availability: "local-available",
    note: "Ollama model gpt-oss:20b is installed — local OpenAI-style reasoning / agent-helper rail.",
  },
  nomic: {
    rail: "nomic",
    tier: "tier-4-local",
    role: "Embeddings · memory / semantic search",
    availability: "local-available",
    note: "Ollama model nomic-embed-text is installed — the local embedding rail for PulseOS / Obsidian memory search; produces embeddings, not deliberation output.",
  },
  gitnexus: {
    rail: "gitnexus",
    tier: "infra",
    role: "Repo graph · impact analysis",
    availability: "available",
    note: "GitNexus CLI + MCP graph — informs repo work; authorizes nothing.",
  },
  obsidian: {
    rail: "obsidian",
    tier: "infra",
    role: "Memory · learning",
    availability: "available",
    note: "Obsidian vault — read-only memory; PulseOS never writes it.",
  },
  phone: {
    rail: "phone",
    tier: "infra",
    role: "Notifications (dry-run)",
    availability: "planned",
    note: "Phase 13 notification transport — dry-run only, no real send.",
  },
};

// ── Council event types ─────────────────────────────────────────────────────

/**
 * The 6 council event types — the lifecycle of a council run. They are a
 * SEPARATE vocabulary from `PULSE_EVENT_TYPES`; the two sets are disjoint (a
 * test enforces it). A council event is derived for display only — it is never
 * appended to the PulseOS event log and never validated as a `PulseEvent`.
 */
export const COUNCIL_EVENT_TYPES = [
  "council.requested",
  "council.model.started",
  "council.model.responded",
  "council.model.reviewed",
  "council.feedback.generated",
  "council.finalized",
] as const;
export type CouncilEventType = (typeof COUNCIL_EVENT_TYPES)[number];

// ── Task kinds + routing matrix ─────────────────────────────────────────────

/** The 9 council task kinds — each routes through a fixed review order. */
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
] as const;
export type CouncilTaskKind = (typeof COUNCIL_TASK_KINDS)[number];

/** A stage in a routing step — the role a rail plays at that point. */
export type CouncilStage =
  | "draft"
  | "research"
  | "synthesis"
  | "analysis"
  | "execute"
  | "review"
  | "summarize"
  | "cleanup";

/**
 * One step in a routing path. `rails` lists the acceptable rails for the step
 * (several when the step allows alternatives, e.g. research). This is metadata
 * — it records the *expected* order; it dispatches nothing.
 */
export interface RoutingStep {
  rails: CouncilRail[];
  role: string;
  stage: CouncilStage;
}

/**
 * The routing matrix — DECLARATIVE metadata, not executable dispatch logic.
 * Each task kind maps to an ordered review path. The invariant Codex required:
 * weaker / narrower / local models appear early; the stronger review agents
 * (Claude, then Codex) appear last. Claude + Codex review is the trust
 * boundary for anything that could influence implementation.
 *
 * The `memory` route is the one exception by design — it is a retrieval lane
 * (embed → search durable memory). It gathers context and influences nothing
 * executable, so it carries no Claude/Codex review step.
 */
export const ROUTING_MATRIX: Record<CouncilTaskKind, RoutingStep[]> = {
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
    {
      rails: ["deepseek", "gptoss"],
      role: "Critique the failure and reasoning",
      stage: "analysis",
    },
    { rails: ["claude"], role: "Apply the fix", stage: "execute" },
    { rails: ["codex"], role: "Final review", stage: "review" },
  ],
  research: [
    {
      rails: ["gemini", "grok", "chatgpt"],
      role: "Research and synthesize sources",
      stage: "research",
    },
    { rails: ["claude", "codex"], role: "Review the synthesis", stage: "review" },
  ],
  planning: [
    { rails: ["chatgpt", "codex"], role: "Synthesize the plan", stage: "synthesis" },
    { rails: ["claude"], role: "Execute the plan", stage: "execute" },
  ],
  synthesis: [
    {
      rails: ["gemma", "gptoss"],
      role: "Draft the reasoning / synthesis",
      stage: "synthesis",
    },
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

/** The routing path for a task kind — the declared, expected review order. */
export function routeFor(kind: CouncilTaskKind): RoutingStep[] {
  return ROUTING_MATRIX[kind];
}

// ── Council run records ─────────────────────────────────────────────────────

/** A reviewer's verdict on one model turn. `pending` until reviewed. */
export const TURN_VERDICTS = ["accepted", "rejected", "improved", "pending"] as const;
export type TurnVerdict = (typeof TURN_VERDICTS)[number];

/** A council run's lifecycle status. */
export const COUNCIL_RUN_STATUSES = ["requested", "in-progress", "finalized"] as const;
export type CouncilRunStatus = (typeof COUNCIL_RUN_STATUSES)[number];

/** Codex's final verdict on a run — the trust boundary. `pending` until set. */
export const CODEX_VERDICTS = ["approved", "blocked", "pending"] as const;
export type CodexVerdict = (typeof CODEX_VERDICTS)[number];

/**
 * One model's contribution to a council run. `outputSummary` is ADVISORY — a
 * description of what the model produced, never the model's raw output and
 * never an instruction. `verdict` stays `pending` until a reviewer (Claude or
 * Codex) records a decision.
 */
export interface CouncilModelTurn {
  rail: CouncilRail;
  /** What this rail was asked to do. */
  role: string;
  stage: CouncilStage;
  /** A short, advisory summary of what the model produced. */
  outputSummary: string;
  verdict: TurnVerdict;
  /** The reviewing rail (usually `claude` or `codex`), or null if unreviewed. */
  reviewedBy: CouncilRail | null;
  /** Reviewer notes — advisory text. */
  notes: string;
}

/**
 * One AI Council run — an append-only observability record. It describes a
 * multi-model deliberation that already happened; it never triggers one.
 * A `CouncilRun` is a SEPARATE local shape: never a `PulseEvent`, never an
 * `ApprovalIntent`, never an `ActionRequest`.
 */
export interface CouncilRun {
  id: string;
  /** The PulseOS task this run belongs to. */
  taskId: string;
  kind: CouncilTaskKind;
  /** A short task description. */
  title: string;
  /** ISO-8601 — when the run was requested. */
  requestedAt: string;
  status: CouncilRunStatus;
  /** The model turns, in order. */
  turns: CouncilModelTurn[];
  /** Codex's final verdict — the trust boundary. `pending` until reviewed. */
  codexVerdict: CodexVerdict;
  /** The final decision text once `finalized`; empty otherwise. */
  finalDecision: string;
  /** Feedback notes captured during the run — advisory. */
  feedbackNotes: string;
}

// ── Council timeline derivation ─────────────────────────────────────────────

/** One derived timeline event — for read-only display only. */
export interface CouncilTimelineEvent {
  seq: number;
  type: CouncilEventType;
  /** The rail this event concerns, or null (run-level events). */
  rail: CouncilRail | null;
  /** The role/stage label, or null. */
  role: string | null;
  summary: string;
  /** A verdict where one applies (turn or Codex), else null. */
  verdict: TurnVerdict | CodexVerdict | null;
}

/**
 * Derive the read-only council timeline from a run — one ordered list of the 6
 * council event types. Pure: a deterministic function of the `CouncilRun`,
 * no I/O. The timeline is for DISPLAY — it triggers nothing.
 *
 * Order: `council.requested`, then per turn `council.model.started` +
 * `council.model.responded` (+ `council.model.reviewed` when reviewed), then
 * `council.feedback.generated` if feedback was captured, then
 * `council.finalized` when the run is finalized.
 */
export function deriveCouncilTimeline(run: CouncilRun): CouncilTimelineEvent[] {
  const events: CouncilTimelineEvent[] = [];
  let seq = 0;

  events.push({
    seq: seq++,
    type: "council.requested",
    rail: null,
    role: null,
    summary: `Council run requested — ${run.kind}: ${run.title}`,
    verdict: null,
  });

  for (const turn of run.turns) {
    events.push({
      seq: seq++,
      type: "council.model.started",
      rail: turn.rail,
      role: turn.role,
      summary: `${turn.rail} started — ${turn.role} (${turn.stage})`,
      verdict: null,
    });
    events.push({
      seq: seq++,
      type: "council.model.responded",
      rail: turn.rail,
      role: turn.role,
      summary: `${turn.rail} responded — ${turn.outputSummary}`,
      verdict: turn.verdict,
    });
    if (turn.reviewedBy !== null && turn.verdict !== "pending") {
      events.push({
        seq: seq++,
        type: "council.model.reviewed",
        rail: turn.reviewedBy,
        role: turn.role,
        summary:
          `${turn.reviewedBy} reviewed ${turn.rail} — ${turn.verdict}` +
          `${turn.notes ? `: ${turn.notes}` : ""}`,
        verdict: turn.verdict,
      });
    }
  }

  if (run.feedbackNotes.trim().length > 0) {
    events.push({
      seq: seq++,
      type: "council.feedback.generated",
      rail: null,
      role: null,
      summary: `Feedback captured — ${run.feedbackNotes}`,
      verdict: null,
    });
  }

  if (run.status === "finalized") {
    events.push({
      seq: seq++,
      type: "council.finalized",
      rail: "codex",
      role: "Final review",
      summary:
        `Council run finalized — Codex ${run.codexVerdict}` +
        `${run.finalDecision ? `: ${run.finalDecision}` : ""}`,
      verdict: run.codexVerdict,
    });
  }

  return events;
}

// ── Local-model feedback loop ───────────────────────────────────────────────

/** The weakness categories a local-model feedback record can flag. */
export const WEAKNESS_KINDS = [
  "wrong",
  "missing-context",
  "hallucination",
  "weak-pattern",
] as const;
export type WeaknessKind = (typeof WEAKNESS_KINDS)[number];

/**
 * One local-model feedback record — what a weaker/local model got wrong on a
 * council run, captured so the next attempt can be primed with better context.
 *
 * It is ADVISORY by construction: `retryRecommended` is a note, never an
 * instruction. Nothing in this module — or anywhere in PulseOS — acts on it:
 * it never triggers a model call, queues work, creates an `ApprovalIntent`, or
 * changes the routing matrix.
 */
export interface LocalModelFeedback {
  id: string;
  /** The `CouncilRun` this feedback is about. */
  runId: string;
  /** A local rail — `qwen`, `deepseek`, or `gemma`. */
  rail: CouncilRail;
  taskKind: CouncilTaskKind;
  /** A short summary of the prompt the local model was given. */
  promptSummary: string;
  /** A short summary of what the local model produced. */
  responseSummary: string;
  /** The reviewing rail — `claude` or `codex`. */
  reviewer: CouncilRail;
  /** Which weakness categories applied. */
  weaknesses: WeaknessKind[];
  /** What was wrong / missing / hallucinated / weak — advisory detail. */
  detail: string;
  /** A better pattern to try next time — advisory text. */
  betterPattern: string;
  /** Whether a retry is worth it — ADVISORY ONLY; nothing acts on this. */
  retryRecommended: boolean;
  reviewNotes: string;
  /** ISO-8601 — when the feedback was recorded. */
  createdAt: string;
}

const LOCAL_RAIL_SET: ReadonlySet<string> = new Set(LOCAL_RAILS);

/** Whether `rail` is a local-model rail the feedback loop tracks. */
export function isLocalRail(rail: string): boolean {
  return LOCAL_RAIL_SET.has(rail);
}

// ── Forbidden keys (the describe-never-instruct guard) ──────────────────────

/**
 * Keys a council record (run, turn, or feedback) must NEVER carry — they would
 * turn an observability record into an instruction, a dispatch, or an
 * authority grant. Mirrors `schema.ts` `FORBIDDEN_PAYLOAD_KEYS` and
 * `actions.ts` `FORBIDDEN_ACTION_PARAM_KEYS`: a council record describes a
 * deliberation; it never instructs, routes, executes, or authorizes.
 */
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
] as const;

const FORBIDDEN_COUNCIL_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_COUNCIL_KEYS);
const COUNCIL_RAIL_SET: ReadonlySet<string> = new Set(COUNCIL_RAILS);
const COUNCIL_TASK_KIND_SET: ReadonlySet<string> = new Set(COUNCIL_TASK_KINDS);
const COUNCIL_RUN_STATUS_SET: ReadonlySet<string> = new Set(COUNCIL_RUN_STATUSES);
const TURN_VERDICT_SET: ReadonlySet<string> = new Set(TURN_VERDICTS);
const CODEX_VERDICT_SET: ReadonlySet<string> = new Set(CODEX_VERDICTS);
const WEAKNESS_KIND_SET: ReadonlySet<string> = new Set(WEAKNESS_KINDS);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Collect any forbidden keys present on a plain object (case-insensitive). */
function forbiddenKeysIn(obj: Record<string, unknown>, label: string): string[] {
  const errors: string[] = [];
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_COUNCIL_KEY_SET.has(key.toLowerCase())) {
      errors.push(
        `${label}.${key}: imperative/dispatch/authority key forbidden — a council record describes, never instructs`,
      );
    }
  }
  return errors;
}

// ── Council-run validation ──────────────────────────────────────────────────

export type CouncilRunValidation =
  | { valid: true; run: CouncilRun }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `CouncilRun`: shape, the forbidden-key guard, and
 * the **finalization gate** Codex required. A run with `status: "finalized"`
 * must carry review metadata — a non-`pending` `codexVerdict`, a non-empty
 * `finalDecision`, and at least one turn reviewed by `claude` or `codex`.
 * Without that, the run is rejected: a council run cannot be finalized without
 * the Claude + Codex review trust boundary being recorded.
 */
export function validateCouncilRun(raw: unknown): CouncilRunValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["council run is not an object"] };
  }

  errors.push(...forbiddenKeysIn(raw, "run"));

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.taskId !== "string" || raw.taskId.length === 0) {
    errors.push("taskId: missing or not a non-empty string");
  }
  if (typeof raw.kind !== "string" || !COUNCIL_TASK_KIND_SET.has(raw.kind)) {
    errors.push("kind: missing or not one of the 9 council task kinds");
  }
  if (typeof raw.title !== "string" || raw.title.length === 0) {
    errors.push("title: missing or empty");
  }
  if (typeof raw.requestedAt !== "string" || Number.isNaN(Date.parse(raw.requestedAt as string))) {
    errors.push("requestedAt: missing or not an ISO-8601 timestamp");
  }
  if (typeof raw.status !== "string" || !COUNCIL_RUN_STATUS_SET.has(raw.status)) {
    errors.push("status: not one of requested/in-progress/finalized");
  }
  if (typeof raw.codexVerdict !== "string" || !CODEX_VERDICT_SET.has(raw.codexVerdict)) {
    errors.push("codexVerdict: not one of approved/blocked/pending");
  }
  if (typeof raw.finalDecision !== "string") {
    errors.push("finalDecision: missing (use an empty string when not finalized)");
  }
  if (typeof raw.feedbackNotes !== "string") {
    errors.push("feedbackNotes: missing (use an empty string when none)");
  }

  // Turns.
  if (!Array.isArray(raw.turns)) {
    errors.push("turns: missing or not an array");
  } else {
    raw.turns.forEach((turn, i) => {
      if (!isPlainObject(turn)) {
        errors.push(`turns[${i}]: not an object`);
        return;
      }
      errors.push(...forbiddenKeysIn(turn, `turns[${i}]`));
      if (typeof turn.rail !== "string" || !COUNCIL_RAIL_SET.has(turn.rail)) {
        errors.push(`turns[${i}].rail: not one of the 14 council rails`);
      }
      if (typeof turn.role !== "string" || turn.role.length === 0) {
        errors.push(`turns[${i}].role: missing or empty`);
      }
      if (typeof turn.outputSummary !== "string" || turn.outputSummary.length === 0) {
        errors.push(`turns[${i}].outputSummary: missing or empty`);
      }
      if (typeof turn.verdict !== "string" || !TURN_VERDICT_SET.has(turn.verdict)) {
        errors.push(`turns[${i}].verdict: not one of accepted/rejected/improved/pending`);
      }
      if (
        turn.reviewedBy !== null &&
        (typeof turn.reviewedBy !== "string" || !COUNCIL_RAIL_SET.has(turn.reviewedBy))
      ) {
        errors.push(`turns[${i}].reviewedBy: not a council rail or null`);
      }
    });
  }

  // The finalization gate — review metadata is mandatory to finalize.
  if (raw.status === "finalized") {
    if (raw.codexVerdict === "pending") {
      errors.push(
        "finalized run: codexVerdict is still 'pending' — Codex review metadata is required to finalize",
      );
    }
    if (typeof raw.finalDecision !== "string" || raw.finalDecision.length === 0) {
      errors.push("finalized run: finalDecision must be a non-empty string");
    }
    if (Array.isArray(raw.turns)) {
      const reviewed = raw.turns.some(
        (t) =>
          isPlainObject(t) &&
          (t.reviewedBy === "claude" || t.reviewedBy === "codex") &&
          typeof t.verdict === "string" &&
          t.verdict !== "pending",
      );
      if (!reviewed) {
        errors.push(
          "finalized run: no turn was reviewed by claude or codex — the review trust boundary is unrecorded",
        );
      }
    }
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, run: raw as unknown as CouncilRun };
}

// ── Local-model feedback validation ─────────────────────────────────────────

export type FeedbackValidation =
  | { valid: true; feedback: LocalModelFeedback }
  | { valid: false; errors: string[] };

/**
 * Validate a raw value as a `LocalModelFeedback`: shape and the forbidden-key
 * guard. The `rail` must be a LOCAL rail — the feedback loop tracks weak local
 * outputs only. `retryRecommended` is validated as a boolean *flag*; it carries
 * no executable meaning.
 */
export function validateLocalModelFeedback(raw: unknown): FeedbackValidation {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["feedback record is not an object"] };
  }

  errors.push(...forbiddenKeysIn(raw, "feedback"));

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.runId !== "string" || raw.runId.length === 0) {
    errors.push("runId: missing or not a non-empty string");
  }
  if (typeof raw.rail !== "string" || !isLocalRail(raw.rail)) {
    errors.push("rail: not a local rail (qwen/deepseek/gemma)");
  }
  if (typeof raw.taskKind !== "string" || !COUNCIL_TASK_KIND_SET.has(raw.taskKind)) {
    errors.push("taskKind: not one of the 9 council task kinds");
  }
  if (typeof raw.promptSummary !== "string" || raw.promptSummary.length === 0) {
    errors.push("promptSummary: missing or empty");
  }
  if (typeof raw.responseSummary !== "string" || raw.responseSummary.length === 0) {
    errors.push("responseSummary: missing or empty");
  }
  if (raw.reviewer !== "claude" && raw.reviewer !== "codex") {
    errors.push("reviewer: must be claude or codex");
  }
  if (!Array.isArray(raw.weaknesses) || raw.weaknesses.length === 0) {
    errors.push("weaknesses: missing or empty — at least one category is required");
  } else {
    for (const w of raw.weaknesses) {
      if (typeof w !== "string" || !WEAKNESS_KIND_SET.has(w)) {
        errors.push(`weaknesses: '${String(w)}' is not a known weakness kind`);
      }
    }
  }
  if (typeof raw.detail !== "string" || raw.detail.length === 0) {
    errors.push("detail: missing or empty");
  }
  if (typeof raw.betterPattern !== "string") {
    errors.push("betterPattern: missing (use an empty string when none)");
  }
  if (typeof raw.retryRecommended !== "boolean") {
    errors.push("retryRecommended: must be a boolean flag (advisory only)");
  }
  if (typeof raw.reviewNotes !== "string") {
    errors.push("reviewNotes: missing (use an empty string when none)");
  }
  if (typeof raw.createdAt !== "string" || Number.isNaN(Date.parse(raw.createdAt as string))) {
    errors.push("createdAt: missing or not an ISO-8601 timestamp");
  }

  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, feedback: raw as unknown as LocalModelFeedback };
}

// ── Reading the council log ─────────────────────────────────────────────────

/**
 * Parse the JSONL council-run log (`.pulseos/council-log.jsonl`). Read-only and
 * lenient — a line that does not parse, or that fails `validateCouncilRun`, is
 * skipped (the dashboard never executes a log line; it only displays valid
 * runs). Pure.
 */
export function parseCouncilLog(text: string): CouncilRun[] {
  const runs: CouncilRun[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (line.trim().length === 0) continue;
    let parsed: unknown;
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
