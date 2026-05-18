import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_WEB_CALL_KEYS,
  WEB_CALL_KEYS,
  WEB_MAX_OUTPUT_TOKENS,
  WEB_PROMPT_CHARS_MAX,
  WEB_PROVIDERS,
  WEB_PROVIDER_REGISTRY,
  WEB_TIMEOUT_MS_MAX,
  buildMockCall,
  capWebOutput,
  checkWebPrompt,
  clampWebTimeout,
  deriveWebCallCouncilEvents,
  estimateCostUsd,
  estimateTokens,
  isWebProvider,
  parseWebCallLog,
  redactWebSecrets,
  resolveProvider,
  summarizeWebCalls,
  summarizeWebPrompt,
  validateWebProviderCall,
  type WebProviderCall,
} from "./web-provider";

const OPENAI = WEB_PROVIDER_REGISTRY.openai;
const MOCK = buildMockCall(
  "web:openai:1",
  OPENAI,
  "gpt-4o-mini",
  "task-25",
  "summarize the PulseOS safety model in one line",
  "2026-05-18T20:00:00.000Z",
);

describe("the web-provider registry", () => {
  it("registers exactly openai/gemini/grok", () => {
    expect([...WEB_PROVIDERS]).toEqual(["openai", "gemini", "grok"]);
  });

  it("enables a live path for OpenAI only — one web rail, no fan-out", () => {
    expect(WEB_PROVIDER_REGISTRY.openai.liveEnabled).toBe(true);
    expect(WEB_PROVIDER_REGISTRY.gemini.liveEnabled).toBe(false);
    expect(WEB_PROVIDER_REGISTRY.grok.liveEnabled).toBe(false);
  });

  it("resolveProvider + isWebProvider agree", () => {
    expect(resolveProvider("openai")).toBe(OPENAI);
    expect(resolveProvider("nope")).toBeNull();
    expect(isWebProvider("grok")).toBe(true);
    expect(isWebProvider("claude")).toBe(false);
  });

  it("keeps a tiny, low-cost model allowlist per provider", () => {
    for (const p of WEB_PROVIDERS) {
      const spec = WEB_PROVIDER_REGISTRY[p];
      expect(spec.modelAllowlist.length).toBeGreaterThan(0);
      expect(spec.modelAllowlist).toContain(spec.defaultModel);
    }
  });
});

describe("bounds — prompt budget, output cap, timeout", () => {
  it("rejects an empty or oversize prompt — never truncates it", () => {
    expect(checkWebPrompt("").ok).toBe(false);
    expect(checkWebPrompt("x".repeat(WEB_PROMPT_CHARS_MAX + 1)).ok).toBe(false);
    expect(checkWebPrompt("a real tiny prompt").ok).toBe(true);
  });

  it("caps output and clamps the timeout", () => {
    expect(capWebOutput("x".repeat(5000))).toContain("output capped");
    expect(clampWebTimeout(999_999)).toBe(WEB_TIMEOUT_MS_MAX);
    expect(clampWebTimeout(-1)).toBeGreaterThan(0);
  });

  it("redacts secrets and summarizes prompts", () => {
    expect(redactWebSecrets("key sk-abcdef0123456789ABCDEF")).toContain("[redacted:api-key]");
    expect(summarizeWebPrompt("  multi   space  ")).toBe("multi space");
  });
});

describe("cost estimation — advisory only", () => {
  it("estimates a sub-cent cost for gpt-4o-mini and never rounds it to 0", () => {
    const cost = estimateCostUsd("gpt-4o-mini", 60, 40);
    expect(cost).toBeGreaterThan(0);
    expect(cost).toBeLessThan(0.01);
  });

  it("returns 0 for an unknown model", () => {
    expect(estimateCostUsd("gpt-unknown", 1000, 1000)).toBe(0);
  });

  it("estimateTokens approximates ~4 chars per token", () => {
    expect(estimateTokens(400)).toBe(100);
    expect(estimateTokens(0)).toBe(0);
  });
});

describe("buildMockCall — the default no-network path", () => {
  it("builds a valid mock call — mode mock, status mock, zero cost", () => {
    expect(validateWebProviderCall(MOCK).valid).toBe(true);
    expect(MOCK.mode).toBe("mock");
    expect(MOCK.status).toBe("mock");
    expect(MOCK.estimatedCostUsd).toBe(0);
    expect(MOCK.advisory).toBe(true);
    expect(MOCK.outputText).toContain("mock");
  });

  it("is deterministic for the same inputs", () => {
    const again = buildMockCall(
      "web:openai:1",
      OPENAI,
      "gpt-4o-mini",
      "task-25",
      "summarize the PulseOS safety model in one line",
      "2026-05-18T20:00:00.000Z",
    );
    expect(again).toEqual(MOCK);
  });
});

describe("validateWebProviderCall — the guards", () => {
  it("rejects an imperative / authority / secret key", () => {
    for (const key of ["execute", "dispatch", "approve", "token", "command"]) {
      expect(validateWebProviderCall({ ...MOCK, [key]: "x" }).valid).toBe(false);
    }
  });

  it("rejects an unknown key and a non-advisory record", () => {
    expect(validateWebProviderCall({ ...MOCK, extra: 1 }).valid).toBe(false);
    expect(validateWebProviderCall({ ...MOCK, advisory: false }).valid).toBe(false);
  });

  it("rejects a model that is not on the provider allowlist", () => {
    expect(validateWebProviderCall({ ...MOCK, model: "gpt-4o" }).valid).toBe(false);
  });

  it("rejects an over-budget prompt and an over-ceiling timeout / token cap", () => {
    expect(validateWebProviderCall({ ...MOCK, promptChars: WEB_PROMPT_CHARS_MAX + 1 }).valid).toBe(
      false,
    );
    expect(validateWebProviderCall({ ...MOCK, timeoutMs: WEB_TIMEOUT_MS_MAX + 1 }).valid).toBe(
      false,
    );
    expect(
      validateWebProviderCall({ ...MOCK, maxOutputTokens: WEB_MAX_OUTPUT_TOKENS + 1 }).valid,
    ).toBe(false);
  });

  it("accepts every honest call status", () => {
    for (const status of ["completed", "timeout", "error", "rejected", "mock"] as const) {
      expect(validateWebProviderCall({ ...MOCK, status }).valid).toBe(true);
    }
  });

  it("FORBIDDEN_WEB_CALL_KEYS never collides with a real field name", () => {
    for (const key of WEB_CALL_KEYS) {
      expect(FORBIDDEN_WEB_CALL_KEYS).not.toContain(key.toLowerCase());
    }
  });
});

describe("parseWebCallLog + summarizeWebCalls", () => {
  it("keeps valid calls and drops junk / invalid lines", () => {
    const live: WebProviderCall = {
      ...MOCK,
      id: "web:openai:2",
      mode: "live",
      status: "completed",
      outputText: "advisory answer",
      outputChars: 15,
      durationMs: 800,
      promptTokens: 18,
      completionTokens: 12,
      estimatedCostUsd: estimateCostUsd("gpt-4o-mini", 18, 12),
      costNote: "advisory estimate",
    };
    const log = [JSON.stringify(MOCK), "junk", JSON.stringify({ ...MOCK, advisory: false }), JSON.stringify(live)].join(
      "\n",
    );
    const calls = parseWebCallLog(log);
    expect(calls.map((c) => c.id)).toEqual(["web:openai:1", "web:openai:2"]);
    const s = summarizeWebCalls(calls);
    expect(s).toEqual({
      total: 2,
      live: 1,
      mock: 1,
      completed: 1,
      totalEstimatedCostUsd: live.estimatedCostUsd,
    });
  });
});

describe("deriveWebCallCouncilEvents — advisory display only", () => {
  it("derives a started + responded council event on the provider's rail", () => {
    const events = deriveWebCallCouncilEvents(MOCK);
    expect(events.map((e) => e.type)).toEqual([
      "council.model.started",
      "council.model.responded",
    ]);
    expect(events[0].rail).toBe("chatgpt");
  });
});

describe("the boundary — a web call is advisory, never an action", () => {
  it("web-provider.ts imports nothing from actions / approvals / action-gateway", () => {
    const src = readFileSync(join(__dirname, "web-provider.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']\.\/actions["']/);
    expect(src).not.toMatch(/from\s+["']\.\/approvals["']/);
    expect(src).not.toMatch(/from\s+["']\.\/action-gateway["']/);
  });
});
