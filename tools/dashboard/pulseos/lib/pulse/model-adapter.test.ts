import { describe, expect, it } from "vitest";

import {
  ADAPTER_RAILS,
  FORBIDDEN_INVOCATION_KEYS,
  MODEL_REGISTRY,
  OUTPUT_CHARS_MAX,
  PROMPT_CHARS_MAX,
  TIMEOUT_MS_MAX,
  capOutput,
  checkPrompt,
  clampTimeout,
  deriveInvocationCouncilEvents,
  isAdapterRail,
  parseInvocationLog,
  redactSecrets,
  resolveModel,
  summarizePrompt,
  validateModelInvocation,
  type ModelInvocation,
} from "./model-adapter";

/** A valid baseline invocation — tests clone and mutate it. */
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

describe("model registry — the 4 local adapter rails", () => {
  it("registers exactly 4 rails, each keyed by its own rail", () => {
    expect(ADAPTER_RAILS).toHaveLength(4);
    for (const rail of ADAPTER_RAILS) {
      expect(MODEL_REGISTRY[rail].rail).toBe(rail);
      expect(MODEL_REGISTRY[rail].ollamaModel.length).toBeGreaterThan(0);
      expect(MODEL_REGISTRY[rail].timeoutMs).toBeLessThanOrEqual(TIMEOUT_MS_MAX);
    }
  });

  it("excludes nomic and the web rails — the adapter is local-generation only", () => {
    expect(isAdapterRail("nomic")).toBe(false);
    expect(isAdapterRail("chatgpt")).toBe(false);
    expect(isAdapterRail("gemini")).toBe(false);
    expect(isAdapterRail("qwen")).toBe(true);
  });

  it("resolveModel returns a spec for a rail and null otherwise", () => {
    expect(resolveModel("deepseek")?.ollamaModel).toBe("deepseek-r1:14b");
    expect(resolveModel("not-a-rail")).toBeNull();
  });
});

describe("clampTimeout — the per-call timeout ceiling", () => {
  it("clamps above the ceiling and rejects non-positive input", () => {
    expect(clampTimeout(999_999)).toBe(TIMEOUT_MS_MAX);
    expect(clampTimeout(30_000)).toBe(30_000);
    expect(clampTimeout(-5)).toBeGreaterThan(0);
    expect(clampTimeout(Number.NaN)).toBeGreaterThan(0);
    expect(clampTimeout(500)).toBe(1_000);
  });
});

describe("checkPrompt — the tiny-prompt budget", () => {
  it("accepts a small prompt and trims it", () => {
    const r = checkPrompt("  hello  ");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.prompt).toBe("hello");
  });

  it("rejects an empty prompt and a non-string", () => {
    expect(checkPrompt("   ").ok).toBe(false);
    expect(checkPrompt(42).ok).toBe(false);
  });

  it("rejects — never truncates — a prompt over the budget", () => {
    const r = checkPrompt("x".repeat(PROMPT_CHARS_MAX + 1));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("tiny-prompt budget");
  });
});

describe("capOutput — the output cap", () => {
  it("leaves short output unchanged", () => {
    expect(capOutput("short")).toBe("short");
  });

  it("truncates long output and marks the elision", () => {
    const capped = capOutput("y".repeat(OUTPUT_CHARS_MAX + 500));
    expect(capped.length).toBeLessThanOrEqual(OUTPUT_CHARS_MAX + 64);
    expect(capped).toContain("output capped");
  });
});

describe("redactSecrets — masking before a record is written", () => {
  it("masks api-key, bearer-token, and NAME_KEY=value shapes", () => {
    expect(redactSecrets("key sk-abcdef0123456789ABCDEF here")).toContain("[redacted:api-key]");
    expect(redactSecrets("Authorization: Bearer abcdefghij0123456789")).toContain(
      "Bearer [redacted:token]",
    );
    expect(redactSecrets("OPENAI_API_KEY=sk-secret-value-here")).toContain("[redacted]");
    expect(redactSecrets("xai-ABCDEFGHIJ0123456789")).toContain("[redacted:api-key]");
  });

  it("leaves ordinary text untouched", () => {
    expect(redactSecrets("an ordinary sentence")).toBe("an ordinary sentence");
  });

  it("summarizePrompt redacts and bounds the summary", () => {
    const s = summarizePrompt(`do a thing sk-abcdef0123456789ABCDEF ${"z".repeat(300)}`);
    expect(s).not.toContain("sk-abcdef");
    expect(s.length).toBeLessThanOrEqual(120);
  });
});

describe("validateModelInvocation — shape, bounds, and the advisory guard", () => {
  it("accepts a well-formed invocation", () => {
    expect(validateModelInvocation(VALID).valid).toBe(true);
  });

  it("rejects a non-object", () => {
    expect(validateModelInvocation(null).valid).toBe(false);
    expect(validateModelInvocation("x").valid).toBe(false);
  });

  it("rejects advisory !== true — advisory is structural", () => {
    const r = validateModelInvocation({ ...VALID, advisory: false });
    expect(r.valid).toBe(false);
  });

  it("rejects a forbidden imperative/secret key", () => {
    for (const key of ["command", "exec", "token", "approve"]) {
      const r = validateModelInvocation({ ...VALID, [key]: "x" });
      expect(r.valid).toBe(false);
    }
    expect(FORBIDDEN_INVOCATION_KEYS).toContain("command");
  });

  it("rejects an unknown key", () => {
    expect(validateModelInvocation({ ...VALID, surprise: 1 }).valid).toBe(false);
  });

  it("rejects a non-adapter rail", () => {
    expect(validateModelInvocation({ ...VALID, rail: "nomic" }).valid).toBe(false);
    expect(validateModelInvocation({ ...VALID, rail: "chatgpt" }).valid).toBe(false);
  });

  it("rejects an over-budget promptChars and a bad timeout", () => {
    expect(validateModelInvocation({ ...VALID, promptChars: PROMPT_CHARS_MAX + 1 }).valid).toBe(
      false,
    );
    expect(validateModelInvocation({ ...VALID, timeoutMs: TIMEOUT_MS_MAX + 1 }).valid).toBe(false);
    expect(validateModelInvocation({ ...VALID, timeoutMs: 0 }).valid).toBe(false);
  });

  it("rejects an unknown status", () => {
    expect(validateModelInvocation({ ...VALID, status: "running" }).valid).toBe(false);
  });
});

describe("parseInvocationLog — lenient JSONL parsing", () => {
  it("keeps valid lines and skips junk", () => {
    const log = [
      JSON.stringify(VALID),
      "not json",
      JSON.stringify({ ...VALID, id: "inv:2", advisory: false }),
      "",
      JSON.stringify({ ...VALID, id: "inv:3" }),
    ].join("\n");
    const runs = parseInvocationLog(log);
    expect(runs.map((r) => r.id)).toEqual(["inv:1", "inv:3"]);
  });
});

describe("deriveInvocationCouncilEvents — display events", () => {
  it("derives a started + responded pair using the council vocabulary", () => {
    const events = deriveInvocationCouncilEvents(VALID);
    expect(events.map((e) => e.type)).toEqual([
      "council.model.started",
      "council.model.responded",
    ]);
    expect(events[1].summary).toContain("advisory");
  });

  it("reports the failure note on a non-completed invocation", () => {
    const events = deriveInvocationCouncilEvents({
      ...VALID,
      status: "timeout",
      note: "aborted at 60000ms",
    });
    expect(events[1].summary).toContain("timeout");
  });
});
