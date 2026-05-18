/** The task taxonomy local models may be routed for. */
export type TaskKind =
  | "code-assist"
  | "reasoning"
  | "plan"
  | "critique"
  | "summarize"
  | "classify"
  | "draft";

/** Primary model and ordered fallbacks for a task. */
export interface RouteSpec {
  primary: string;
  fallbacks: string[];
}

export interface RouteRequest {
  task: TaskKind;
  prompt: string;
}

export type AdvisoryStatus = "ok" | "failed";

/**
 * The result of routing a task to a local model. ALWAYS advisory — the output
 * is a suggestion for review by Claude or Codex, never an applied action. The
 * local model has no tool authority.
 */
export interface AdvisoryResult {
  advisory: true;
  disclaimer: string;
  task: TaskKind;
  model: string;
  status: AdvisoryStatus;
  output: string;
  retries: number;
  fallbackUsed: boolean;
  durationMs: number;
  failureReason?: string;
}
