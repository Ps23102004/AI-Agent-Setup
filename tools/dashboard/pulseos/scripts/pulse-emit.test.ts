import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

import {
  FORBIDDEN_PAYLOAD_KEYS as SCHEMA_FORBIDDEN_KEYS,
  PULSE_EVENT_TYPES,
  PULSE_RAILS,
  PULSE_SEVERITIES,
} from "../lib/pulse/schema";
import {
  EVENT_TYPES,
  FORBIDDEN_PAYLOAD_KEYS,
  LOG_DIR,
  RAILS,
  SEVERITIES,
  emit,
  trimToCap,
  validateEmittable,
} from "./pulse-emit.mjs";

const FIXTURE = readFileSync(
  fileURLToPath(new URL("../lib/pulse/fixtures/events.jsonl", import.meta.url)),
  "utf8",
);

/** A well-formed emittable event, with optional overrides. */
function validEvent(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt-2026-05-18T00:00:00Z-1",
    seq: 1,
    ts: "2026-05-18T00:00:00Z",
    type: "task.created",
    task_id: "task-x",
    rail: "claude",
    summary: "a valid event",
    severity: "info",
    payload: { project: "ai-os" },
    ...overrides,
  };
}

const tempLogs: string[] = [];
function tempLog(name: string): string {
  const p = join(LOG_DIR, `test-${name}.jsonl`);
  tempLogs.push(p);
  return p;
}

afterEach(() => {
  for (const p of tempLogs.splice(0)) {
    rmSync(p, { force: true });
  }
});

describe("event vocabulary parity", () => {
  it("emitter enums match lib/pulse/schema.ts (drift fails here)", () => {
    expect([...EVENT_TYPES].sort()).toEqual([...PULSE_EVENT_TYPES].sort());
    expect([...RAILS].sort()).toEqual([...PULSE_RAILS].sort());
    expect([...SEVERITIES].sort()).toEqual([...PULSE_SEVERITIES].sort());
  });

  it("emitter FORBIDDEN_PAYLOAD_KEYS matches the canonical list in schema.ts", () => {
    // The reader and the emitter must reject the same imperative/authority/
    // secret keys — drift would open a one-sided gap in the guard.
    expect([...FORBIDDEN_PAYLOAD_KEYS].sort()).toEqual([...SCHEMA_FORBIDDEN_KEYS].sort());
  });
});

describe("validateEmittable", () => {
  it("accepts a well-formed event", () => {
    expect(validateEmittable(validEvent()).valid).toBe(true);
  });

  it("accepts the 14 valid fixture events and rejects the 1 malformed one", () => {
    const parsed = FIXTURE.split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
      .map((l) => {
        try {
          return JSON.parse(l) as unknown;
        } catch {
          return null;
        }
      });
    const passed = parsed.filter((e) => e !== null && validateEmittable(e).valid);
    const failed = parsed.filter((e) => e === null || !validateEmittable(e).valid);
    expect(passed).toHaveLength(14);
    expect(failed).toHaveLength(1);
  });

  it("rejects unknown type / rail / severity", () => {
    expect(validateEmittable(validEvent({ type: "task.exploded" })).valid).toBe(false);
    expect(validateEmittable(validEvent({ rail: "wizard" })).valid).toBe(false);
    expect(validateEmittable(validEvent({ severity: "fatal" })).valid).toBe(false);
  });

  it("rejects a missing required field and an over-long summary", () => {
    const e = validEvent();
    delete (e as Record<string, unknown>).task_id;
    expect(validateEmittable(e).valid).toBe(false);
    expect(validateEmittable(validEvent({ summary: "x".repeat(241) })).valid).toBe(false);
  });

  it("rejects an imperative / authority / secret payload key", () => {
    for (const key of ["command", "approved", "token", "next_action"]) {
      // pulse-emit.mjs is plain JS — type the result loosely rather than rely
      // on discriminated-union narrowing of an inferred type.
      const result = validateEmittable(validEvent({ payload: { [key]: "x" } })) as {
        valid: boolean;
        errors?: string[];
      };
      expect(result.valid).toBe(false);
      expect((result.errors ?? []).join()).toMatch(/imperative\/authority\/secret/);
    }
  });

  it("rejects a nested (non-scalar) payload value", () => {
    expect(validateEmittable(validEvent({ payload: { nested: { a: 1 } } })).valid).toBe(false);
    expect(validateEmittable(validEvent({ payload: { list: [1, 2] } })).valid).toBe(false);
  });
});

describe("trimToCap", () => {
  it("keeps only the most recent `max` lines", () => {
    expect(trimToCap(["a", "b", "c", "d"], 2)).toEqual(["c", "d"]);
  });

  it("leaves a short log untouched", () => {
    expect(trimToCap(["a"], 5)).toEqual(["a"]);
  });
});

describe("emit", () => {
  it("appends exactly one JSONL line per call", () => {
    const log = tempLog("append");
    emit(validEvent({ id: "evt-a", seq: 1 }), log);
    emit(validEvent({ id: "evt-b", seq: 2 }), log);
    const lines = readFileSync(log, "utf8").split("\n").filter((l) => l.trim().length > 0);
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[1]).id).toBe("evt-b");
  });

  it("throws on an invalid event and writes nothing", () => {
    const log = tempLog("invalid");
    expect(() => emit(validEvent({ rail: "wizard" }), log)).toThrow(/invalid event/);
    expect(existsSync(log)).toBe(false);
  });

  it("refuses any path outside the .pulseos/ telemetry dir", () => {
    expect(() => emit(validEvent(), "/tmp/pulse-evil.jsonl")).toThrow(/outside the allowed/);
    expect(() => emit(validEvent(), join(LOG_DIR, "..", "escape.jsonl"))).toThrow(
      /outside the allowed/,
    );
  });
});
