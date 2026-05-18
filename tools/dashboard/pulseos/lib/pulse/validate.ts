/**
 * PulseOS Observer — event validation.
 *
 * Pure, read-only classification. Mirrors events/pulse-event.schema.json by
 * hand (no schema-validator dependency). An invalid event is *surfaced* as
 * rejected — never silently dropped, never silently accepted, never executed.
 */

import {
  FORBIDDEN_PAYLOAD_KEYS,
  PULSE_EVENT_TYPES,
  PULSE_RAILS,
  PULSE_SEVERITIES,
  type EventSource,
  type PulseEvent,
  type PulseEventType,
  type PulseRail,
  type PulseSeverity,
} from "./schema";

const EVENT_TYPE_SET: ReadonlySet<string> = new Set(PULSE_EVENT_TYPES);
const RAIL_SET: ReadonlySet<string> = new Set(PULSE_RAILS);
const SEVERITY_SET: ReadonlySet<string> = new Set(PULSE_SEVERITIES);
const FORBIDDEN_KEY_SET: ReadonlySet<string> = new Set(FORBIDDEN_PAYLOAD_KEYS);

export type ValidationResult =
  | { valid: true; event: PulseEvent }
  | { valid: false; errors: string[] };

/** A line of the event log that failed to parse or validate. */
export interface InvalidEvent {
  /** 1-based line number in the source log. */
  line: number;
  /** The raw text of the offending line. */
  raw: string;
  errors: string[];
}

export interface ParsedLog {
  events: PulseEvent[];
  invalid: InvalidEvent[];
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Validate one raw value as a PulseEvent. Collects every problem found so the
 * feed can show a precise reason — it does not stop at the first error.
 */
export function validateEvent(raw: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isPlainObject(raw)) {
    return { valid: false, errors: ["event is not an object"] };
  }

  if (typeof raw.id !== "string" || raw.id.length === 0) {
    errors.push("id: missing or not a non-empty string");
  }
  if (typeof raw.seq !== "number" || !Number.isInteger(raw.seq) || raw.seq < 0) {
    errors.push("seq: missing or not a non-negative integer");
  }
  if (typeof raw.ts !== "string" || Number.isNaN(Date.parse(raw.ts))) {
    errors.push("ts: missing or not an ISO-8601 timestamp");
  }
  if (typeof raw.type !== "string" || !EVENT_TYPE_SET.has(raw.type)) {
    errors.push(`type: missing or not one of the 15 event types`);
  }
  if (typeof raw.task_id !== "string" || raw.task_id.length === 0) {
    errors.push("task_id: missing or not a non-empty string");
  }
  if (typeof raw.rail !== "string" || !RAIL_SET.has(raw.rail)) {
    errors.push("rail: missing or not one of the 9 rails");
  }
  if (typeof raw.summary !== "string" || raw.summary.length === 0) {
    errors.push("summary: missing or empty");
  } else if (raw.summary.length > 240) {
    errors.push("summary: longer than 240 chars");
  }
  if (typeof raw.severity !== "string" || !SEVERITY_SET.has(raw.severity)) {
    errors.push("severity: missing or not info/warn/error");
  }
  if (!isPlainObject(raw.payload)) {
    errors.push("payload: missing or not an object");
  } else {
    // Reader-side guard (defence in depth): an event describes a fact — it
    // never instructs. Reject imperative/authority/secret payload keys and
    // non-scalar values even if a hand-edited local log slipped them past
    // `pulse-emit`. A rejected event is surfaced as invalid, never rendered.
    for (const [key, value] of Object.entries(raw.payload)) {
      if (FORBIDDEN_KEY_SET.has(key.toLowerCase())) {
        errors.push(
          `payload.${key}: imperative/authority/secret key forbidden — events describe, never instruct`,
        );
      }
      if (value !== null && typeof value === "object") {
        errors.push(
          `payload.${key}: nested objects/arrays not allowed — payload values must be scalar`,
        );
      }
    }
  }

  if (errors.length > 0) return { valid: false, errors };

  // Every field checked above — the cast is sound.
  return {
    valid: true,
    event: {
      id: raw.id as string,
      seq: raw.seq as number,
      ts: raw.ts as string,
      type: raw.type as PulseEventType,
      task_id: raw.task_id as string,
      rail: raw.rail as PulseRail,
      summary: raw.summary as string,
      severity: raw.severity as PulseSeverity,
      payload: raw.payload as Record<string, unknown>,
    },
  };
}

/**
 * Parse a JSONL event log. Blank lines are skipped; every other line is parsed
 * and validated. Valid events are returned sorted by `seq`; invalid lines are
 * returned separately with their line number and reason.
 */
export function parseEventLog(text: string): ParsedLog {
  const events: PulseEvent[] = [];
  const invalid: InvalidEvent[] = [];

  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim().length === 0) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      invalid.push({ line: i + 1, raw, errors: [`not valid JSON: ${(err as Error).message}`] });
      continue;
    }

    const result = validateEvent(parsed);
    if (result.valid) {
      events.push(result.event);
    } else {
      invalid.push({ line: i + 1, raw, errors: result.errors });
    }
  }

  events.sort((a, b) => a.seq - b.seq);
  return { events, invalid };
}

// ── Event-log resolution ────────────────────────────────────────────────────

/** Max events the Observer payload returns — bounds the payload size. */
export const OBSERVER_EVENT_CAP = 1000;

export interface ResolvedEventLog {
  events: PulseEvent[];
  invalid: InvalidEvent[];
  /** Whether these events came from the local runtime log or the fixture. */
  eventSource: EventSource;
}

/**
 * Resolve which event log the Observer shows. The local runtime log wins when
 * it yields at least one valid event; otherwise the fixture is the fallback
 * (no local log, an empty log, or a log with no valid lines).
 *
 * Pure — it takes log *content* and never touches the filesystem, so it can
 * neither read nor write any file. Malformed lines are surfaced in `invalid`,
 * never executed. The returned events are capped at `OBSERVER_EVENT_CAP`.
 */
export function resolveEventLog(
  localContent: string | null,
  fixtureContent: string,
): ResolvedEventLog {
  if (localContent !== null) {
    const local = parseEventLog(localContent);
    if (local.events.length > 0) {
      return {
        events: local.events.slice(-OBSERVER_EVENT_CAP),
        invalid: local.invalid,
        eventSource: "local",
      };
    }
  }
  const fixture = parseEventLog(fixtureContent);
  return {
    events: fixture.events.slice(-OBSERVER_EVENT_CAP),
    invalid: fixture.invalid,
    eventSource: "fixture",
  };
}
