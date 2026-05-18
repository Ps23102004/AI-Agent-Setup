import assert from "node:assert/strict";
import test from "node:test";

import type { LlmRouterConfig } from "./lib/config.js";
import { isLocalUrl } from "./lib/ollama.js";
import { modelChain } from "./lib/registry.js";
import { route } from "./lib/router.js";

const CFG: LlmRouterConfig = {
  ollamaUrl: "http://localhost:11434",
  timeoutMs: 2000,
  maxRetries: 1,
  maxPromptChars: 24_000,
  routing: {
    "code-assist": { primary: "qwen2.5-coder:14b", fallbacks: ["qwen3-coder:30b"] },
    reasoning: { primary: "deepseek-r1:14b", fallbacks: [] },
  },
};

test("modelChain returns the primary first, then fallbacks", () => {
  const chain = modelChain(CFG, "code-assist");
  assert.equal(chain[0], "qwen2.5-coder:14b");
  assert.equal(chain[1], "qwen3-coder:30b");
});

test("modelChain falls back to a default for an unconfigured task", () => {
  assert.ok(modelChain(CFG, "draft").length > 0);
});

test("isLocalUrl accepts only loopback hosts", () => {
  assert.equal(isLocalUrl("http://localhost:11434"), true);
  assert.equal(isLocalUrl("http://127.0.0.1:11434"), true);
  assert.equal(isLocalUrl("http://[::1]:11434"), true);
  assert.equal(isLocalUrl("http://evil.example.com"), false);
  assert.equal(isLocalUrl("http://10.0.0.5:11434"), false);
});

test("route on an unreachable Ollama returns an advisory failed result", async () => {
  const badCfg: LlmRouterConfig = { ...CFG, ollamaUrl: "http://127.0.0.1:1", timeoutMs: 1500 };
  const result = await route(badCfg, { task: "reasoning", prompt: "test" });
  assert.equal(result.advisory, true);
  assert.equal(result.status, "failed");
  assert.ok(result.disclaimer.includes("Advisory only"));
  assert.equal(typeof result.retries, "number");
});

test("a non-local Ollama URL is refused — no prompt is sent off-host", async () => {
  const offHost: LlmRouterConfig = { ...CFG, ollamaUrl: "http://evil.example.com", timeoutMs: 1500 };
  const result = await route(offHost, { task: "reasoning", prompt: "sensitive context" });
  assert.equal(result.status, "failed");
  assert.ok((result.failureReason ?? "").includes("non-local"));
});
