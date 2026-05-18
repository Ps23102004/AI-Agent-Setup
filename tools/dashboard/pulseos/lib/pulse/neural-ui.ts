/**
 * PulseOS — Phase 20: the neural-UI model (the pure half).
 *
 * Phase 20 upgrades the PulseOS canvas into a neural-style view: 8 named
 * tentacles, the council rails behind them, and live handoff activity. This
 * module is the pure data layer — the 8 tentacles and the function that maps
 * the live Observer payload counts onto them.
 *
 * The honesty rule: every tentacle declares a `capability` —
 *   - `real`      — backed by a real local capability built in Phases 15–19
 *                   (a model adapter, the council runtime, the phone dispatch,
 *                   the controlled-action runner);
 *   - `simulated` — the tentacle exists as a rail, but its live capability is
 *                   gated or not yet built (web research, deep memory).
 * The UI renders the badge from this field — `real` vs `simulated` is never
 * guessed; it is declared here and shown verbatim.
 *
 * Pure: no I/O, no React, no network — client- and server-safe, unit-testable.
 */

import type { CouncilRail } from "./council";

// ── The 8 tentacles ─────────────────────────────────────────────────────────

/** The 8 PulseOS tentacles — the named orchestration roles of the neural UI. */
export const TENTACLE_IDS = [
  "planner",
  "coder",
  "critic",
  "researcher",
  "memory",
  "notifier",
  "validator",
  "visualizer",
] as const;
export type TentacleId = (typeof TENTACLE_IDS)[number];

/** Whether a tentacle is backed by a real local capability or is still simulated. */
export type TentacleCapability = "real" | "simulated";

/** One tentacle's static definition. */
export interface Tentacle {
  id: TentacleId;
  label: string;
  /** The council rail that primarily drives this tentacle. */
  councilRail: CouncilRail;
  capability: TentacleCapability;
  /** What the tentacle does. */
  description: string;
  /** The PulseOS phase that gave the tentacle its capability (or will). */
  phase: string;
}

/**
 * The 8 tentacles. `capability` is the honest 2026-05-18 posture: planner,
 * coder, critic, notifier, validator, visualizer, and memory are backed by
 * real Phase 15–24 work (memory retrieval shipped in Phase 22); only
 * researcher — the gated Tier-3 web rails — is still `simulated`.
 */
export const TENTACLES: Record<TentacleId, Tentacle> = {
  planner: {
    id: "planner",
    label: "Planner",
    councilRail: "codex",
    capability: "real",
    description: "Plans the council run and reviews it last (Codex).",
    phase: "Phase 16 — council runtime",
  },
  coder: {
    id: "coder",
    label: "Coder",
    councilRail: "qwen",
    capability: "real",
    description: "Drafts code via the local Qwen adapter.",
    phase: "Phase 15 — model adapter",
  },
  critic: {
    id: "critic",
    label: "Critic",
    councilRail: "deepseek",
    capability: "real",
    description: "Critiques failures via the local DeepSeek adapter.",
    phase: "Phase 15 — model adapter",
  },
  researcher: {
    id: "researcher",
    label: "Researcher",
    councilRail: "gemini",
    capability: "simulated",
    description: "Web research — the Tier-3 web rails stay gated; no live call.",
    phase: "gated — web provider call",
  },
  memory: {
    id: "memory",
    label: "Memory",
    councilRail: "obsidian",
    capability: "real",
    description: "Semantic memory retrieval over repo-local knowledge (Phase 22).",
    phase: "Phase 22 — memory intelligence",
  },
  notifier: {
    id: "notifier",
    label: "Notifier",
    councilRail: "phone",
    capability: "real",
    description: "Outbound workflow notifications (dry-run dispatch).",
    phase: "Phase 17 — phone dispatch",
  },
  validator: {
    id: "validator",
    label: "Validator",
    councilRail: "gitnexus",
    capability: "real",
    description: "Runs the allowlisted controlled actions (tests, build, status).",
    phase: "Phase 19 — controlled actions",
  },
  visualizer: {
    id: "visualizer",
    label: "Visualizer",
    councilRail: "claude",
    capability: "real",
    description: "The PulseOS Observer itself — renders all of the above.",
    phase: "Phase 1–20 — the dashboard",
  },
};

const TENTACLE_ID_SET: ReadonlySet<string> = new Set(TENTACLE_IDS);

/** Whether `id` is one of the 8 tentacles. */
export function isTentacle(id: string): id is TentacleId {
  return TENTACLE_ID_SET.has(id);
}

// ── Live activity ───────────────────────────────────────────────────────────

/** The Observer-payload counts the neural UI animates from. */
export interface NeuralCounts {
  modelInvocations: number;
  councilRuns: number;
  phoneSends: number;
  controlResults: number;
  approvalGrants: number;
}

/** One tentacle's live state, derived from the payload counts. */
export interface TentacleState {
  tentacle: Tentacle;
  /** How many real records currently back this tentacle. */
  activity: number;
  /** Whether the tentacle is live now — has activity, or is inherently live. */
  live: boolean;
}

/**
 * Derive each tentacle's live state from the Observer payload counts. Pure and
 * deterministic. `activity` for a `simulated` tentacle is always 0 — a
 * simulated rail has no real records to count. The `visualizer` is inherently
 * `live` (the dashboard is always rendering).
 */
export function deriveTentacleActivity(counts: NeuralCounts): TentacleState[] {
  const activityFor = (id: TentacleId): number => {
    switch (id) {
      case "planner":
        return counts.councilRuns;
      case "coder":
      case "critic":
        return counts.modelInvocations;
      case "notifier":
        return counts.phoneSends;
      case "validator":
        return counts.controlResults;
      default:
        // researcher is simulated; memory + visualizer have no payload count
        // to map (memory activity is the Phase 22 index, surfaced elsewhere).
        return 0;
    }
  };

  return TENTACLE_IDS.map((id) => {
    const tentacle = TENTACLES[id];
    const activity = tentacle.capability === "real" ? activityFor(id) : 0;
    return {
      tentacle,
      activity,
      live: id === "visualizer" ? true : activity > 0,
    };
  });
}

/** Counts of how the 8 tentacles split — real vs simulated, live vs idle. Pure. */
export function summarizeTentacles(states: TentacleState[]): {
  total: number;
  real: number;
  simulated: number;
  live: number;
} {
  return {
    total: states.length,
    real: states.filter((s) => s.tentacle.capability === "real").length,
    simulated: states.filter((s) => s.tentacle.capability === "simulated").length,
    live: states.filter((s) => s.live).length,
  };
}
