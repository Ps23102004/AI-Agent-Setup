import { describe, expect, it } from "vitest";

import {
  FORBIDDEN_WEB_CALL_KEYS as TS_FORBIDDEN,
  WEB_CALL_KEYS as TS_CALL_KEYS,
  WEB_MAX_OUTPUT_TOKENS as TS_MAX_TOKENS,
  WEB_PROMPT_CHARS_MAX as TS_PROMPT_MAX,
  WEB_PROVIDERS as TS_PROVIDERS,
  buildMockCall as tsBuildMock,
  capWebOutput as tsCap,
  checkWebPrompt as tsCheck,
  clampWebTimeout as tsClamp,
  estimateCostUsd as tsCost,
  parseWebCallLog as tsParse,
  redactWebSecrets as tsRedact,
  resolveProvider as tsResolve,
  summarizeWebCalls as tsSummarize,
  validateWebProviderCall as tsValidate,
} from "../lib/pulse/web-provider";
import {
  FORBIDDEN_WEB_CALL_KEYS,
  WEB_CALL_LOG_PATH,
  WEB_CALL_KEYS,
  WEB_MAX_OUTPUT_TOKENS,
  WEB_PROMPT_CHARS_MAX,
  WEB_PROVIDERS,
  WEB_PROVIDER_REGISTRY,
  buildMockCall,
  capWebOutput,
  checkWebPrompt,
  clampWebTimeout,
  estimateCostUsd,
  parseWebCallLog,
  redactWebSecrets,
  resolveProvider,
  summarizeWebCalls,
  validateWebProviderCall,
} from "./pulse-web.mjs";

const SPEC = WEB_PROVIDER_REGISTRY.openai;
const MOCK = buildMockCall("web:openai:1", SPEC, "gpt-4o-mini", "t", "tiny prompt", "2026-05-18T20:00:00.000Z");

describe("pulse-web ↔ web-provider.ts parity (drift fails here)", () => {
  it("provider list, key sets, and bounds match the canonical module", () => {
    expect([...WEB_PROVIDERS].sort()).toEqual([...TS_PROVIDERS].sort());
    expect([...WEB_CALL_KEYS].sort()).toEqual([...TS_CALL_KEYS].sort());
    expect([...FORBIDDEN_WEB_CALL_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
    expect(WEB_PROMPT_CHARS_MAX).toBe(TS_PROMPT_MAX);
    expect(WEB_MAX_OUTPUT_TOKENS).toBe(TS_MAX_TOKENS);
  });

  it("resolveProvider + clampWebTimeout + checkWebPrompt agree", () => {
    expect(resolveProvider("openai")).toEqual(tsResolve("openai"));
    expect(resolveProvider("nope")).toBe(tsResolve("nope"));
    expect(clampWebTimeout(999_999)).toBe(tsClamp(999_999));
    expect(checkWebPrompt("ok")).toEqual(tsCheck("ok"));
    expect(checkWebPrompt("x".repeat(99_999))).toEqual(tsCheck("x".repeat(99_999)));
  });

  it("capWebOutput + redactWebSecrets + estimateCostUsd agree", () => {
    expect(capWebOutput("x".repeat(5000))).toBe(tsCap("x".repeat(5000)));
    expect(redactWebSecrets("sk-abcdef0123456789ABCDEF")).toBe(tsRedact("sk-abcdef0123456789ABCDEF"));
    expect(estimateCostUsd("gpt-4o-mini", 60, 40)).toBe(tsCost("gpt-4o-mini", 60, 40));
  });

  it("buildMockCall agrees with the canonical module", () => {
    expect(buildMockCall("web:openai:1", SPEC, "gpt-4o-mini", "t", "tiny prompt", "2026-05-18T20:00:00.000Z")).toEqual(
      tsBuildMock("web:openai:1", SPEC, "gpt-4o-mini", "t", "tiny prompt", "2026-05-18T20:00:00.000Z"),
    );
  });

  it("validateWebProviderCall + parseWebCallLog + summarizeWebCalls agree", () => {
    for (const candidate of [MOCK, { ...MOCK, dispatch: "go" }, { ...MOCK, model: "gpt-4o" }, { ...MOCK, advisory: false }]) {
      expect(validateWebProviderCall(candidate).valid).toBe(tsValidate(candidate).valid);
    }
    const log = [JSON.stringify(MOCK), "junk"].join("\n");
    expect(parseWebCallLog(log)).toEqual(tsParse(log));
    expect(summarizeWebCalls([MOCK])).toEqual(tsSummarize([MOCK]));
  });
});

describe("pulse-web — Phase 25 CLI helpers", () => {
  it("points the web-call log at the git-ignored .pulseos dir", () => {
    expect(WEB_CALL_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]web-calls\.jsonl$/);
  });

  it("a mock call is advisory, zero-cost, and never live", () => {
    expect(MOCK.advisory).toBe(true);
    expect(MOCK.mode).toBe("mock");
    expect(MOCK.estimatedCostUsd).toBe(0);
    expect(validateWebProviderCall(MOCK).valid).toBe(true);
  });

  it("rejects a web call carrying an imperative / authority key", () => {
    for (const key of ["execute", "dispatch", "approve", "token"]) {
      expect(validateWebProviderCall({ ...MOCK, [key]: "x" }).valid).toBe(false);
    }
  });
});
