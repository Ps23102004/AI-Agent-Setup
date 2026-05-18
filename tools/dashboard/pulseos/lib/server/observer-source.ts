/**
 * PulseObserverSource — the single read-only seam for the Observer's data.
 *
 * - `loadObserverPayload()` — the fixture Hub + the resolved event log.
 * - `loadObserverPayloadLive()` — additionally merges real read-only liveness
 *   (Phase 2 Slice 2) and infrastructure signals (Slice 3).
 *
 * Event log (Phase 3 Slice 2): the **local runtime log**
 * `.pulseos/events.jsonl` is used when it has at least one valid event; the
 * curated fixture is the fallback (no local log, empty, or no valid lines).
 * `eventSource` records which won.
 *
 * Read-only: this reads fixture files, the local event log, and one-shot
 * liveness probes — it never writes anything. The payload is a "live overlay"
 * and is explicitly NON-AUTHORITATIVE — a failure falls back to the fixture.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { parseActionResults } from "@/lib/pulse/action-gateway";
import type { ActionResult } from "@/lib/pulse/actions";
import { parseGrantLedger, type ApprovalGrant } from "@/lib/pulse/approval-bridge";
import { parseBrowserPlanLog, type BrowserPlan } from "@/lib/pulse/browser-plan";
import { parseDemoLog, type DemoRun } from "@/lib/pulse/demo";
import { parseMemoryIndex, summarizeIndex, type MemorySummary } from "@/lib/pulse/memory";
import {
  parseControlLog,
  type ControlledActionResult,
} from "@/lib/pulse/controlled-actions";
import {
  deriveApprovalQueue,
  parseApprovalLedger,
  type ApprovalIntent,
} from "@/lib/pulse/approvals";
import {
  parseCouncilLog,
  validateCouncilRun,
  type CouncilRun,
  type LocalModelFeedback,
} from "@/lib/pulse/council";
import { mergeLiveness } from "@/lib/pulse/derive";
import { parseFeedbackLog, summarizeFeedback, type FeedbackSummary } from "@/lib/pulse/feedback";
import {
  parseWebCallLog,
  summarizeWebCalls,
  type WebCallSummary,
  type WebProviderCall,
} from "@/lib/pulse/web-provider";
import { parseInvocationLog, type ModelInvocation } from "@/lib/pulse/model-adapter";
import { unreachableOctogent, type OctogentState } from "@/lib/pulse/octogent";
import { parsePhoneSendLog, type PhoneSendRecord } from "@/lib/pulse/phone-dispatch";
import {
  parsePhoneLiveSendLog,
  summarizePhoneLiveSends,
  type PhoneLiveSendRecord,
  type PhoneLiveSummary,
} from "@/lib/pulse/phone-live";
import type {
  EventSource,
  HubState,
  InfraSignal,
  LivenessSource,
  PulseEvent,
} from "@/lib/pulse/schema";
import { resolveEventLog, type InvalidEvent } from "@/lib/pulse/validate";

import { collectLiveness } from "./liveness";
import { collectOctogent } from "./octogent";
import { collectSignals } from "./signals";

export interface ObserverPayload {
  hub: HubState;
  events: PulseEvent[];
  invalid: InvalidEvent[];
  /** Infrastructure signals — tool/host facts, kept separate from `events`. */
  signals: InfraSignal[];
  /**
   * The approval queue — the folded `.pulseos/approval-ledger.jsonl` (Phase
   * 10). Read-only / advisory: an approval records a human's intent; it never
   * releases or executes work. Empty when there is no local ledger.
   */
  approvals: ApprovalIntent[];
  /**
   * The action-results log — `.pulseos/action-results.jsonl` (Phase 12). Each
   * record is the outcome of one gateway run (`completed` / `rejected`).
   * Read-only display: PulseOS shows results; the dashboard runs nothing.
   */
  actionResults: ActionResult[];
  /**
   * The recorded AI Council runs (Phase 14) — the local
   * `.pulseos/council-log.jsonl` when present, else the curated fixture. Each
   * `CouncilRun` is an append-only observability record: it describes a
   * multi-model deliberation; PulseOS never calls a model and never routes
   * work. Read-only display only.
   */
  councilRuns: CouncilRun[];
  /**
   * The local-model invocation log (Phase 15) — `.pulseos/model-invocations.jsonl`,
   * newest-first. Each `ModelInvocation` is an append-only ADVISORY record of one
   * bounded Ollama call written by the manual `pulse-model` CLI. Read-only
   * display: PulseOS shows invocations; the dashboard calls no model.
   */
  modelInvocations: ModelInvocation[];
  /**
   * The council feedback log (Phase 24) — `.pulseos/feedback-log.jsonl`,
   * newest-first. Each `LocalModelFeedback` is hardened, append-only advisory
   * evidence of what a weak local model got wrong on a council run. Read-only
   * display: feedback cannot retry, dispatch, approve, or act — `retryRecommended`
   * is a note, and nothing in PulseOS acts on it.
   */
  feedback: LocalModelFeedback[];
  /** Counts of the council feedback log — per rail, per weakness, retry tally. */
  feedbackSummary: FeedbackSummary;
  /**
   * The web-provider call log (Phase 25) — `.pulseos/web-calls.jsonl`,
   * newest-first. Each `WebProviderCall` is an append-only ADVISORY record of
   * one bounded web call — `live` (a real request) or `mock`. Read-only
   * display: a web response is an advisory council event, never an approval or
   * an action; the dashboard makes no web call.
   */
  webCalls: WebProviderCall[];
  /** Counts of the web-call log — live vs mock, completed, total est. cost. */
  webCallSummary: WebCallSummary;
  /**
   * The outbound phone-send log (Phase 17) — `.pulseos/phone-sends.jsonl`,
   * newest-first. Each `PhoneSendRecord` is an append-only dry-run audit entry
   * for one outbound workflow notification. Read-only display: nothing was
   * transmitted; the dashboard has no inbound surface.
   */
  phoneSends: PhoneSendRecord[];
  /**
   * The gated live outbound-notification log (Phase 26) —
   * `.pulseos/phone-live-sends.jsonl`, newest-first. Each `PhoneLiveSendRecord`
   * honestly records whether a checkpoint notification was `delivered`,
   * `failed`, previewed (`dry-run`), or `blocked`. Read-only display:
   * outbound-only, no inbound surface; a live send needs every readiness gate.
   */
  phoneLiveSends: PhoneLiveSendRecord[];
  /** Counts of the live-send log — delivered / failed / dry-run / blocked. */
  phoneLiveSummary: PhoneLiveSummary;
  /**
   * The approval-grant ledger (Phase 18) — `.pulseos/approval-grants.jsonl`, in
   * append order (the hash chain depends on order). Each `ApprovalGrant` is a
   * hardened, hash-chained governance record. Read-only display: a grant
   * records authority; it never executes anything.
   */
  approvalGrants: ApprovalGrant[];
  /**
   * The controlled-action audit log (Phase 19) — `.pulseos/control-log.jsonl`,
   * newest-first. Each `ControlledActionResult` is one allowlisted-action
   * attempt (dry-run / completed / rejected / blocked / killed). Read-only
   * display: the dashboard runs nothing.
   */
  controlResults: ControlledActionResult[];
  /** Whether the Phase 19 kill switch (`.pulseos/KILL`) is engaged. */
  killSwitchEngaged: boolean;
  /**
   * The Octogent integration state (Phase 20) — the result of one read-only
   * probe of the already-running local Octogent API. `dataSource` is `real`
   * when the API answered, `unreachable` otherwise — Octogent state is never
   * faked and has no fixture fallback.
   */
  octogent: OctogentState;
  /**
   * The browser-plan log (Phase 21) — `.pulseos/browser-plans.jsonl`,
   * newest-first. Each `BrowserPlan` proposes ONE read-only browser action.
   * Read-only display: PulseOS plans; it never opens a browser.
   */
  browserPlans: BrowserPlan[];
  /**
   * The memory-index summary (Phase 22) — counts of indexed chunks per source
   * and how many carry an embedding. Only the SUMMARY is in the payload, never
   * the full index (the embedding vectors would bloat it). Read-only.
   */
  memorySummary: MemorySummary;
  /**
   * The supervised-demo log (Phase 23) — `.pulseos/demo-runs.jsonl`,
   * newest-first. Each `DemoRun` is a 12-step end-to-end walkthrough.
   * Read-only display.
   */
  demoRuns: DemoRun[];
  /** Whether `events` came from the local runtime log or the fixture. */
  eventSource: EventSource;
  /** Whether Hub node liveness is real or from the fixture. */
  livenessSource: LivenessSource;
  /** When this payload was assembled (not an audit timestamp). */
  generatedAt: string;
}

function fixturesDir(): string {
  return join(process.cwd(), "lib", "pulse", "fixtures");
}

/** The local runtime telemetry log written by `pulse-emit` (git-ignored). */
function localEventLogPath(): string {
  return join(process.cwd(), ".pulseos", "events.jsonl");
}

/** The local approval ledger written by `pulse-approval` (git-ignored). */
function approvalLedgerPath(): string {
  return join(process.cwd(), ".pulseos", "approval-ledger.jsonl");
}

/** The local action-results log written by `pulse-action` (git-ignored). */
function actionResultsPath(): string {
  return join(process.cwd(), ".pulseos", "action-results.jsonl");
}

/** The local council-run log written by `pulse-council` (git-ignored). */
function councilLogPath(): string {
  return join(process.cwd(), ".pulseos", "council-log.jsonl");
}

/** The curated council-run fixture — the fallback when there is no local log. */
function councilFixturePath(): string {
  return join(fixturesDir(), "council-runs.json");
}

/** The local model-invocation log written by `pulse-model` (git-ignored). */
function modelInvocationsPath(): string {
  return join(process.cwd(), ".pulseos", "model-invocations.jsonl");
}

/**
 * Read the local model-invocation log (Phase 15), newest-first. Read-only and
 * defensive — a missing or unreadable log yields an empty list. PulseOS never
 * writes this log; `pulse-model` is the only writer and stays manual.
 */
function readModelInvocations(): ModelInvocation[] {
  try {
    const path = modelInvocationsPath();
    if (!existsSync(path)) return [];
    return parseInvocationLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** The local council feedback log written by `pulse-council-run feedback` (git-ignored). */
function feedbackLogPath(): string {
  return join(process.cwd(), ".pulseos", "feedback-log.jsonl");
}

/**
 * Read the local council feedback log (Phase 24), newest-first. Read-only and
 * defensive — a missing or unreadable log yields an empty list. PulseOS never
 * writes this log; `pulse-council-run feedback` is the only writer and stays
 * manual. The parser drops any record failing the forbidden-key or secrets
 * guard.
 */
function readFeedback(): LocalModelFeedback[] {
  try {
    const path = feedbackLogPath();
    if (!existsSync(path)) return [];
    return parseFeedbackLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** The local web-call log written by `pulse-web` (git-ignored). */
function webCallsPath(): string {
  return join(process.cwd(), ".pulseos", "web-calls.jsonl");
}

/**
 * Read the local web-provider call log (Phase 25), newest-first. Read-only and
 * defensive — a missing or unreadable log yields an empty list. PulseOS never
 * writes this log; `pulse-web` is the only writer and stays manual.
 */
function readWebCalls(): WebProviderCall[] {
  try {
    const path = webCallsPath();
    if (!existsSync(path)) return [];
    return parseWebCallLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** The local phone-send log written by `pulse-phone` (git-ignored). */
function phoneSendsPath(): string {
  return join(process.cwd(), ".pulseos", "phone-sends.jsonl");
}

/**
 * Read the local outbound phone-send log (Phase 17), newest-first. Read-only
 * and defensive — a missing or unreadable log yields an empty list. PulseOS
 * never writes this log; `pulse-phone` is the only writer and stays manual.
 */
function readPhoneSends(): PhoneSendRecord[] {
  try {
    const path = phoneSendsPath();
    if (!existsSync(path)) return [];
    return parsePhoneSendLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** The local gated live-send log written by `pulse-phone-live` (git-ignored). */
function phoneLiveSendsPath(): string {
  return join(process.cwd(), ".pulseos", "phone-live-sends.jsonl");
}

/**
 * Read the local gated live outbound-notification log (Phase 26), newest-first.
 * Read-only and defensive — a missing or unreadable log yields an empty list.
 * PulseOS never writes this log; `pulse-phone-live` is the only writer and
 * stays manual.
 */
function readPhoneLiveSends(): PhoneLiveSendRecord[] {
  try {
    const path = phoneLiveSendsPath();
    if (!existsSync(path)) return [];
    return parsePhoneLiveSendLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** The local approval-grant ledger written by `pulse-approval-grant` (git-ignored). */
function approvalGrantsPath(): string {
  return join(process.cwd(), ".pulseos", "approval-grants.jsonl");
}

/**
 * Read the local approval-grant ledger (Phase 18), in append order — the hash
 * chain depends on order, so this is NOT reversed. Read-only and defensive — a
 * missing or unreadable ledger yields an empty list. PulseOS never writes this
 * ledger; `pulse-approval-grant` is the only writer and stays manual.
 */
function readApprovalGrants(): ApprovalGrant[] {
  try {
    const path = approvalGrantsPath();
    if (!existsSync(path)) return [];
    return parseGrantLedger(readFileSync(path, "utf8"));
  } catch {
    return [];
  }
}

/** The local controlled-action audit log written by `pulse-control` (git-ignored). */
function controlLogPath(): string {
  return join(process.cwd(), ".pulseos", "control-log.jsonl");
}

/**
 * Read the local controlled-action audit log (Phase 19), newest-first.
 * Read-only and defensive. PulseOS never writes this log; `pulse-control` is
 * the only writer and stays manual.
 */
function readControlResults(): ControlledActionResult[] {
  try {
    const path = controlLogPath();
    if (!existsSync(path)) return [];
    return parseControlLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** Whether the Phase 19 kill switch file (`.pulseos/KILL`) is present. */
function readKillSwitch(): boolean {
  try {
    return existsSync(join(process.cwd(), ".pulseos", "KILL"));
  } catch {
    return false;
  }
}

/** The local browser-plan log written by `pulse-browser-plan` (git-ignored). */
function browserPlansPath(): string {
  return join(process.cwd(), ".pulseos", "browser-plans.jsonl");
}

/**
 * Read the local browser-plan log (Phase 21), newest-first. Read-only and
 * defensive. PulseOS never writes this log; `pulse-browser-plan` is the only
 * writer and stays manual.
 */
function readBrowserPlans(): BrowserPlan[] {
  try {
    const path = browserPlansPath();
    if (!existsSync(path)) return [];
    return parseBrowserPlanLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/** The local memory index written by `pulse-memory` (git-ignored). */
function memoryIndexPath(): string {
  return join(process.cwd(), ".pulseos", "memory-index.jsonl");
}

/**
 * Read the local memory index (Phase 22) and return only its SUMMARY — the
 * per-source counts. The full index (with embedding vectors) is never put in
 * the payload. Read-only and defensive — a missing index yields zero counts.
 */
function readMemorySummary(): MemorySummary {
  try {
    const path = memoryIndexPath();
    if (!existsSync(path)) return { total: 0, doc: 0, council: 0, feedback: 0, embedded: 0 };
    return summarizeIndex(parseMemoryIndex(readFileSync(path, "utf8")));
  } catch {
    return { total: 0, doc: 0, council: 0, feedback: 0, embedded: 0 };
  }
}

/** The local supervised-demo log written by `pulse-demo` (git-ignored). */
function demoRunsPath(): string {
  return join(process.cwd(), ".pulseos", "demo-runs.jsonl");
}

/**
 * Read the local supervised-demo log (Phase 23), newest-first. Read-only and
 * defensive. PulseOS never writes this log; `pulse-demo` is the only writer
 * and stays manual.
 */
function readDemoRuns(): DemoRun[] {
  try {
    const path = demoRunsPath();
    if (!existsSync(path)) return [];
    return parseDemoLog(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/**
 * Read the local runtime event log if it exists. Returns its raw content, or
 * `null` when there is no log (which triggers the fixture fallback). Read-only
 * and defensive — any read failure is treated as "no local log".
 */
function readLocalEventLog(): string | null {
  try {
    const path = localEventLogPath();
    return existsSync(path) ? readFileSync(path, "utf8") : null;
  } catch {
    return null;
  }
}

/**
 * Read + fold the local approval ledger (Phase 10). Read-only and defensive —
 * a missing or unreadable ledger yields an empty queue. PulseOS never writes
 * the ledger; `pulse-approval` is the only writer and stays manual.
 */
function readApprovalLedger(): ApprovalIntent[] {
  try {
    const path = approvalLedgerPath();
    if (!existsSync(path)) return [];
    return deriveApprovalQueue(parseApprovalLedger(readFileSync(path, "utf8")).records);
  } catch {
    return [];
  }
}

/**
 * Read the local action-results log (Phase 12), newest-first. Read-only and
 * defensive — a missing or unreadable log yields an empty list. PulseOS never
 * writes this log; `pulse-action` is the only writer and stays manual.
 */
function readActionResults(): ActionResult[] {
  try {
    const path = actionResultsPath();
    if (!existsSync(path)) return [];
    return parseActionResults(readFileSync(path, "utf8")).reverse();
  } catch {
    return [];
  }
}

/**
 * Read the recorded AI Council runs (Phase 14): the local
 * `.pulseos/council-log.jsonl` when it has at least one valid run, else the
 * curated `council-runs.json` fixture. Read-only and defensive — any read
 * failure falls through to the fixture, and an unreadable fixture yields an
 * empty list. PulseOS never writes this log; `pulse-council` is the only
 * writer and stays manual.
 */
function readCouncilRuns(): CouncilRun[] {
  try {
    const local = councilLogPath();
    if (existsSync(local)) {
      const runs = parseCouncilLog(readFileSync(local, "utf8"));
      if (runs.length > 0) return runs;
    }
  } catch {
    /* fall through to the fixture */
  }
  try {
    const raw = JSON.parse(readFileSync(councilFixturePath(), "utf8")) as unknown;
    if (!Array.isArray(raw)) return [];
    const runs: CouncilRun[] = [];
    for (const entry of raw) {
      const validation = validateCouncilRun(entry);
      if (validation.valid) runs.push(validation.run);
    }
    return runs;
  } catch {
    return [];
  }
}

/**
 * Load the Observer payload: the fixture Hub plus the resolved event log
 * (local runtime log if non-empty, else the fixture). Read-only; no collectors
 * are started; no file is written.
 */
export function loadObserverPayload(): ObserverPayload {
  const dir = fixturesDir();
  const hub = JSON.parse(readFileSync(join(dir, "hub-state.json"), "utf8")) as HubState;
  const fixtureEvents = readFileSync(join(dir, "events.jsonl"), "utf8");

  const resolved = resolveEventLog(readLocalEventLog(), fixtureEvents);
  const feedback = readFeedback();
  const webCalls = readWebCalls();
  const phoneLiveSends = readPhoneLiveSends();

  return {
    hub,
    events: resolved.events,
    invalid: resolved.invalid,
    eventSource: resolved.eventSource,
    signals: [],
    approvals: readApprovalLedger(),
    actionResults: readActionResults(),
    councilRuns: readCouncilRuns(),
    modelInvocations: readModelInvocations(),
    feedback,
    feedbackSummary: summarizeFeedback(feedback),
    webCalls,
    webCallSummary: summarizeWebCalls(webCalls),
    phoneSends: readPhoneSends(),
    phoneLiveSends,
    phoneLiveSummary: summarizePhoneLiveSends(phoneLiveSends),
    approvalGrants: readApprovalGrants(),
    controlResults: readControlResults(),
    killSwitchEngaged: readKillSwitch(),
    octogent: unreachableOctogent("not probed — sync payload (use loadObserverPayloadLive)"),
    browserPlans: readBrowserPlans(),
    memorySummary: readMemorySummary(),
    demoRuns: readDemoRuns(),
    livenessSource: "fixture",
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Load the Observer payload with real read-only data merged in: liveness on
 * the Hub agent/tool nodes, and infrastructure signals. Liveness and signals
 * are collected in parallel and each fails closed — a failure leaves the
 * fixture value (Hub) or an empty list (signals). The event log is resolved by
 * `loadObserverPayload` and unaffected by liveness.
 */
export async function loadObserverPayloadLive(): Promise<ObserverPayload> {
  const base = loadObserverPayload();
  const [liveness, signals, octogent] = await Promise.all([
    collectLiveness().catch(() => null),
    collectSignals().catch(() => [] as InfraSignal[]),
    collectOctogent().catch((err) =>
      unreachableOctogent(`Octogent probe failed — ${(err as Error).message}`),
    ),
  ]);
  return {
    ...base,
    hub: liveness ? mergeLiveness(base.hub, liveness) : base.hub,
    signals,
    octogent,
    livenessSource: liveness ? "live" : "fixture",
  };
}
