import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { OBSERVER_EVENT_CAP, parseEventLog, resolveEventLog, validateEvent } from "./validate";

const FIXTURE = readFileSync(new URL("./fixtures/events.jsonl", import.meta.url), "utf8");

function validEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt-2026-05-17T00:00:00Z-1",
    seq: 1,
    ts: "2026-05-17T00:00:00Z",
    type: "task.created",
    task_id: "task-x",
    rail: "claude",
    summary: "a valid event",
    severity: "info",
    payload: {},
    ...overrides,
  };
}

describe("validateEvent", () => {
  it("accepts a well-formed event", () => {
    const result = validateEvent(validEvent());
    expect(result.valid).toBe(true);
  });

  it("rejects a non-object", () => {
    expect(validateEvent("nope").valid).toBe(false);
    expect(validateEvent(null).valid).toBe(false);
    expect(validateEvent([]).valid).toBe(false);
  });

  it("rejects an unknown event type", () => {
    const result = validateEvent(validEvent({ type: "task.exploded" }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join()).toMatch(/type/);
  });

  it("rejects an unknown rail", () => {
    const result = validateEvent(validEvent({ rail: "wizard" }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join()).toMatch(/rail/);
  });

  it("rejects a missing required field", () => {
    const e = validEvent();
    delete (e as Record<string, unknown>).task_id;
    const result = validateEvent(e);
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.join()).toMatch(/task_id/);
  });

  it("rejects a non-integer seq", () => {
    expect(validateEvent(validEvent({ seq: 1.5 })).valid).toBe(false);
    expect(validateEvent(validEvent({ seq: -1 })).valid).toBe(false);
  });

  it("rejects an over-long summary", () => {
    const result = validateEvent(validEvent({ summary: "x".repeat(241) }));
    expect(result.valid).toBe(false);
  });

  it("rejects a bad severity and a non-object payload", () => {
    expect(validateEvent(validEvent({ severity: "fatal" })).valid).toBe(false);
    expect(validateEvent(validEvent({ payload: "x" })).valid).toBe(false);
  });

  it("collects every problem, not just the first", () => {
    const result = validateEvent(validEvent({ rail: "wizard", severity: "fatal" }));
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.errors.length).toBeGreaterThanOrEqual(2);
  });
});

describe("parseEventLog", () => {
  it("parses the fixture into 14 valid events and 1 rejected line", () => {
    const { events, invalid } = parseEventLog(FIXTURE);
    expect(events).toHaveLength(14);
    expect(invalid).toHaveLength(1);
  });

  it("surfaces the malformed event with its line number — never silently drops it", () => {
    const { invalid } = parseEventLog(FIXTURE);
    expect(invalid[0].line).toBe(15);
    expect(invalid[0].errors.length).toBeGreaterThan(0);
  });

  it("returns valid events sorted by seq", () => {
    const { events } = parseEventLog(FIXTURE);
    const seqs = events.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
  });

  it("skips blank lines and reports malformed JSON", () => {
    const log = ['{"not":"valid event"}', "", "   ", "{ broken json"].join("\n");
    const { events, invalid } = parseEventLog(log);
    expect(events).toHaveLength(0);
    expect(invalid).toHaveLength(2);
    expect(invalid[1].errors.join()).toMatch(/JSON/);
  });
});

describe("resolveEventLog", () => {
  const line = (over: Record<string, unknown>) => JSON.stringify(validEvent(over));

  it("falls back to the fixture when there is no local log", () => {
    const r = resolveEventLog(null, FIXTURE);
    expect(r.eventSource).toBe("fixture");
    expect(r.events).toHaveLength(14);
  });

  it("uses the local log when it has at least one valid event", () => {
    const local = [line({ id: "evt-a", seq: 0 }), line({ id: "evt-b", seq: 1 })].join("\n");
    const r = resolveEventLog(local, FIXTURE);
    expect(r.eventSource).toBe("local");
    expect(r.events).toHaveLength(2);
  });

  it("ignores malformed lines in the local log without crashing", () => {
    const local = [line({ id: "evt-a", seq: 0 }), "{ broken", '{"bad":"event"}'].join("\n");
    const r = resolveEventLog(local, FIXTURE);
    expect(r.eventSource).toBe("local");
    expect(r.events).toHaveLength(1);
    expect(r.invalid).toHaveLength(2);
  });

  it("falls back to the fixture for an empty or all-malformed local log", () => {
    expect(resolveEventLog("", FIXTURE).eventSource).toBe("fixture");
    expect(resolveEventLog("   \n  ", FIXTURE).eventSource).toBe("fixture");
    expect(resolveEventLog("{ broken\n{not json", FIXTURE).eventSource).toBe("fixture");
  });

  it("caps the events returned at OBSERVER_EVENT_CAP, keeping the most recent", () => {
    const many = Array.from({ length: OBSERVER_EVENT_CAP + 25 }, (_, i) =>
      line({ id: `evt-${i}`, seq: i }),
    ).join("\n");
    const r = resolveEventLog(many, FIXTURE);
    expect(r.events).toHaveLength(OBSERVER_EVENT_CAP);
    expect(r.events[r.events.length - 1].seq).toBe(OBSERVER_EVENT_CAP + 24);
  });

  it("is pure — resolves from content strings, touching no filesystem", () => {
    // Given only strings it returns a result: it has no path to read or write,
    // so Observer ingestion cannot write anything.
    const r = resolveEventLog(line({ id: "evt-x", seq: 0 }), FIXTURE);
    expect(r.eventSource).toBe("local");
    expect(r.events).toHaveLength(1);
  });
});
