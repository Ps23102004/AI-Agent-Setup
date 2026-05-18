import { describe, expect, it } from "vitest";

import {
  ADAPTER_RAILS as TS_RAILS,
  FORBIDDEN_INVOCATION_KEYS as TS_FORBIDDEN,
  INVOCATION_KEYS as TS_KEYS,
  INVOCATION_STATUSES as TS_STATUSES,
  MODEL_REGISTRY as TS_REGISTRY,
  OUTPUT_CHARS_MAX as TS_OUTPUT_MAX,
  PROMPT_CHARS_MAX as TS_PROMPT_MAX,
  capOutput as tsCapOutput,
  checkPrompt as tsCheckPrompt,
  redactSecrets as tsRedact,
  validateModelInvocation as tsValidate,
  type ModelInvocation,
} from "../lib/pulse/model-adapter";
import {
  ADAPTER_RAILS,
  FORBIDDEN_INVOCATION_KEYS,
  INVOCATION_KEYS,
  INVOCATION_STATUSES,
  MODEL_LOG_PATH,
  MODEL_REGISTRY,
  OUTPUT_CHARS_MAX,
  PROMPT_CHARS_MAX,
  appendInvocation,
  capOutput,
  checkPrompt,
  parseInvocationLog,
  redactSecrets,
  validateModelInvocation,
} from "./pulse-model.mjs";

const VALID: ModelInvocation = {
  id: "inv:1",
  taskId: "task-15",
  rail: "qwen",
  ollamaModel: "qwen2.5-coder:14b",
  promptSummary: "summarize a small function",
  promptChars: 42,
  outputText: "advisory draft output",
  outputChars: 21,
  status: "completed",
  timeoutMs: 60_000,
  durationMs: 1234,
  note: "completed within budget",
  advisory: true,
  ranAt: "2026-05-18T18:00:00.000Z",
};

describe("pulse-model ↔ model-adapter.ts parity (drift fails here)", () => {
  it("rails, statuses, keys, and bounds match the canonical module", () => {
    expect([...ADAPTER_RAILS].sort()).toEqual([...TS_RAILS].sort());
    expect([...INVOCATION_STATUSES].sort()).toEqual([...TS_STATUSES].sort());
    expect([...INVOCATION_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect(PROMPT_CHARS_MAX).toBe(TS_PROMPT_MAX);
    expect(OUTPUT_CHARS_MAX).toBe(TS_OUTPUT_MAX);
  });

  it("the forbidden-key list matches", () => {
    expect([...FORBIDDEN_INVOCATION_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
  });

  it("the model registry is identical", () => {
    expect(MODEL_REGISTRY).toEqual(TS_REGISTRY);
  });

  it("checkPrompt / capOutput / redactSecrets agree with the canonical module", () => {
    const samples = ["", "  ok  ", "x".repeat(PROMPT_CHARS_MAX + 1)];
    for (const s of samples) expect(checkPrompt(s)).toEqual(tsCheckPrompt(s));
    expect(capOutput("y".repeat(OUTPUT_CHARS_MAX + 9))).toEqual(
      tsCapOutput("y".repeat(OUTPUT_CHARS_MAX + 9)),
    );
    expect(redactSecrets("sk-abcdef0123456789ABCDEF")).toEqual(
      tsRedact("sk-abcdef0123456789ABCDEF"),
    );
  });

  it("validateModelInvocation agrees on valid and invalid records", () => {
    const cases: unknown[] = [
      VALID,
      { ...VALID, advisory: false },
      { ...VALID, rail: "nomic" },
      { ...VALID, command: "rm" },
      null,
    ];
    for (const c of cases) {
      expect(validateModelInvocation(c).valid).toBe(tsValidate(c).valid);
    }
  });
});

describe("pulse-model — validation + log helpers", () => {
  it("accepts a well-formed invocation and rejects a non-advisory one", () => {
    expect(validateModelInvocation(VALID).valid).toBe(true);
    expect(validateModelInvocation({ ...VALID, advisory: false }).valid).toBe(false);
  });

  it("parseInvocationLog keeps valid lines and skips junk", () => {
    const log = [JSON.stringify(VALID), "junk", "", JSON.stringify({ ...VALID, id: "inv:2" })].join(
      "\n",
    );
    expect(parseInvocationLog(log).map((r) => r.id)).toEqual(["inv:1", "inv:2"]);
  });

  it("points the invocation log at the git-ignored .pulseos dir", () => {
    expect(MODEL_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]model-invocations\.jsonl$/);
  });

  it("appendInvocation refuses a path outside .pulseos/", () => {
    expect(() => appendInvocation(VALID, "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
