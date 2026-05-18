import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  COUNCIL_EVENT_TYPES as TS_EVENT_TYPES,
  COUNCIL_RAILS as TS_RAILS,
  COUNCIL_TASK_KINDS as TS_TASK_KINDS,
  FORBIDDEN_COUNCIL_KEYS as TS_FORBIDDEN,
  ROUTING_MATRIX as TS_ROUTING,
  routeFor as tsRouteFor,
  validateCouncilRun as tsValidate,
} from "../lib/pulse/council";
import {
  COUNCIL_EVENT_TYPES,
  COUNCIL_LOG_PATH,
  COUNCIL_RAILS,
  COUNCIL_TASK_KINDS,
  FORBIDDEN_COUNCIL_KEYS,
  ROUTING_MATRIX,
  appendCouncilRun,
  parseCouncilLog,
  routeFor,
  validateCouncilRun,
} from "./pulse-council.mjs";

/** The curated council-run fixture. */
const FIXTURE_RUNS: unknown[] = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../lib/pulse/fixtures/council-runs.json", import.meta.url)),
    "utf8",
  ),
);

describe("pulse-council ↔ council.ts parity (drift fails here)", () => {
  it("rails, event types, and task kinds match the canonical module", () => {
    expect([...COUNCIL_RAILS].sort()).toEqual([...TS_RAILS].sort());
    expect([...COUNCIL_EVENT_TYPES].sort()).toEqual([...TS_EVENT_TYPES].sort());
    expect([...COUNCIL_TASK_KINDS].sort()).toEqual([...TS_TASK_KINDS].sort());
  });

  it("the forbidden-key list matches", () => {
    expect([...FORBIDDEN_COUNCIL_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
  });

  it("the routing matrix is identical", () => {
    expect(ROUTING_MATRIX).toEqual(TS_ROUTING);
    for (const kind of TS_TASK_KINDS) {
      expect(routeFor(kind)).toEqual(tsRouteFor(kind));
    }
  });

  it("validateCouncilRun agrees on every fixture run", () => {
    for (const run of FIXTURE_RUNS) {
      expect(validateCouncilRun(run).valid).toBe(tsValidate(run).valid);
    }
  });
});

describe("pulse-council — validation + log helpers", () => {
  it("accepts every fixture run as a valid CouncilRun", () => {
    for (const run of FIXTURE_RUNS) {
      expect(validateCouncilRun(run).valid).toBe(true);
    }
  });

  it("rejects a finalized run with no recorded review", () => {
    const bad = JSON.parse(JSON.stringify(FIXTURE_RUNS[0])) as Record<string, unknown>;
    (bad.turns as Array<Record<string, unknown>>).forEach((t) => {
      t.reviewedBy = null;
      t.verdict = "pending";
    });
    expect(validateCouncilRun(bad).valid).toBe(false);
  });

  it("parseCouncilLog round-trips a JSONL log", () => {
    const text = FIXTURE_RUNS.map((r) => JSON.stringify(r)).join("\n");
    expect(parseCouncilLog(text)).toHaveLength(FIXTURE_RUNS.length);
  });

  it("points the council log at the git-ignored .pulseos dir", () => {
    expect(COUNCIL_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]council-log\.jsonl$/);
  });

  it("appendCouncilRun refuses a path outside .pulseos/", () => {
    expect(() => appendCouncilRun(FIXTURE_RUNS[0], "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
