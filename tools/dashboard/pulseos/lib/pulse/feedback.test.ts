import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { validateCouncilRun, type CouncilRun, type LocalModelFeedback } from "./council";
import {
  FEEDBACK_RECORD_KEYS,
  FORBIDDEN_FEEDBACK_KEYS,
  buildFeedbackRecord,
  clipFeedbackText,
  feedbackMemoryRef,
  feedbackSearchText,
  feedbackToMemoryText,
  looksLikeSecret,
  parseFeedbackLog,
  redactSecrets,
  searchFeedback,
  summarizeFeedback,
  summarizeFeedbackRecord,
  validateFeedbackRecord,
  type FeedbackInput,
} from "./feedback";

const INPUT: FeedbackInput = {
  runId: "run:coding:1",
  rail: "qwen",
  taskKind: "coding",
  promptSummary: "draft a refactor of the auth module",
  responseSummary: "produced a refactor that dropped the null check",
  reviewer: "claude",
  weaknesses: ["missing-context", "weak-pattern"],
  detail: "the model did not see the existing guard clause and removed it",
  betterPattern: "prime the model with the surrounding function before drafting",
  retryRecommended: true,
  reviewNotes: "qwen needs the call site, not just the function body",
};

const RECORD: LocalModelFeedback = buildFeedbackRecord(
  INPUT,
  "fb:qwen:1",
  "2026-05-18T19:00:00.000Z",
);

describe("buildFeedbackRecord — building advisory evidence", () => {
  it("builds a valid LocalModelFeedback with the 13 fields", () => {
    expect(Object.keys(RECORD).sort()).toEqual([...FEEDBACK_RECORD_KEYS].sort());
    expect(validateFeedbackRecord(RECORD).valid).toBe(true);
  });

  it("redacts a secret pasted into a text field", () => {
    const leaky = buildFeedbackRecord(
      { ...INPUT, detail: "the model echoed sk-abcdef0123456789ABCDEF in its answer" },
      "fb:qwen:2",
      "2026-05-18T19:01:00.000Z",
    );
    expect(leaky.detail).not.toContain("sk-abcdef0123456789ABCDEF");
    expect(leaky.detail).toContain("[redacted:api-key]");
    expect(validateFeedbackRecord(leaky).valid).toBe(true);
  });

  it("coerces retryRecommended to a strict boolean", () => {
    const r = buildFeedbackRecord(
      { ...INPUT, retryRecommended: "yes" as unknown as boolean },
      "fb:qwen:3",
      "2026-05-18T19:02:00.000Z",
    );
    expect(r.retryRecommended).toBe(false);
  });
});

describe("validateFeedbackRecord — the hardened guards", () => {
  it("rejects an imperative / dispatch / retry / approval / action key", () => {
    for (const key of ["execute", "retry", "retryNow", "dispatch", "approval", "command", "action"]) {
      const bad = { ...RECORD, [key]: "x" };
      const v = validateFeedbackRecord(bad);
      expect(v.valid).toBe(false);
    }
  });

  it("rejects an inbound key — feedback never receives", () => {
    for (const key of ["reply", "inbound", "incoming"]) {
      expect(validateFeedbackRecord({ ...RECORD, [key]: "x" }).valid).toBe(false);
    }
  });

  it("rejects a secret-bearing text field even if hand-edited past redaction", () => {
    const leak = { ...RECORD, betterPattern: "set OPENAI_API_KEY=sk-abcdef0123456789ABCDEF" };
    expect(validateFeedbackRecord(leak).valid).toBe(false);
  });

  it("rejects an unknown key, a non-local rail, and an unknown weakness", () => {
    expect(validateFeedbackRecord({ ...RECORD, extra: 1 }).valid).toBe(false);
    expect(validateFeedbackRecord({ ...RECORD, rail: "claude" }).valid).toBe(false);
    expect(validateFeedbackRecord({ ...RECORD, weaknesses: ["nope"] }).valid).toBe(false);
  });

  it("requires a runId — feedback must cite its council run", () => {
    expect(validateFeedbackRecord({ ...RECORD, runId: "" }).valid).toBe(false);
  });

  it("retryRecommended must be a boolean — never an executable instruction", () => {
    expect(validateFeedbackRecord({ ...RECORD, retryRecommended: "true" }).valid).toBe(false);
    expect(validateFeedbackRecord({ ...RECORD, retryRecommended: 1 }).valid).toBe(false);
  });

  it("FORBIDDEN_FEEDBACK_KEYS never collides with a real field name", () => {
    for (const key of FEEDBACK_RECORD_KEYS) {
      expect(FORBIDDEN_FEEDBACK_KEYS).not.toContain(key.toLowerCase());
    }
  });
});

describe("parseFeedbackLog — lenient, drops invalid records", () => {
  it("keeps valid records and drops junk / invalid / secret-bearing lines", () => {
    const log = [
      JSON.stringify(RECORD),
      "not json",
      JSON.stringify({ ...RECORD, id: "fb:qwen:bad", weaknesses: [] }),
      JSON.stringify({ ...RECORD, id: "fb:qwen:dispatch", dispatch: "go" }),
      JSON.stringify({ ...RECORD, id: "fb:qwen:ok2" }),
    ].join("\n");
    expect(parseFeedbackLog(log).map((r) => r.id)).toEqual(["fb:qwen:1", "fb:qwen:ok2"]);
  });
});

describe("summarizeFeedback — counts only, triggers nothing", () => {
  it("counts per rail, per weakness, retry tally, and reviewer", () => {
    const records = [
      RECORD,
      buildFeedbackRecord(
        { ...INPUT, rail: "deepseek", weaknesses: ["hallucination"], retryRecommended: false, reviewer: "codex" },
        "fb:deepseek:1",
        "2026-05-18T19:05:00.000Z",
      ),
    ];
    const s = summarizeFeedback(records);
    expect(s.total).toBe(2);
    expect(s.byRail.qwen).toBe(1);
    expect(s.byRail.deepseek).toBe(1);
    expect(s.byWeakness.hallucination).toBe(1);
    expect(s.byWeakness["missing-context"]).toBe(1);
    expect(s.retryRecommended).toBe(1);
    expect(s.byReviewer).toEqual({ claude: 1, codex: 1 });
  });
});

describe("searchFeedback — advisory keyword retrieval", () => {
  it("ranks records by query-word overlap", () => {
    const other = buildFeedbackRecord(
      { ...INPUT, rail: "gemma", detail: "summary omitted the deployment steps", weaknesses: ["wrong"] },
      "fb:gemma:1",
      "2026-05-18T19:06:00.000Z",
    );
    const hits = searchFeedback("guard clause null check", [RECORD, other], 5);
    expect(hits[0]?.record.id).toBe("fb:qwen:1");
    expect(hits[0]?.score).toBeGreaterThan(0);
  });

  it("returns nothing for an empty query", () => {
    expect(searchFeedback("", [RECORD], 5)).toEqual([]);
  });
});

describe("memory bridge + helpers", () => {
  it("renders a cited, redacted memory line", () => {
    const text = feedbackToMemoryText(RECORD);
    expect(text).toContain("qwen");
    expect(text).toContain("Retry recommended: yes (advisory)");
    expect(feedbackMemoryRef(RECORD)).toBe("feedback-log.jsonl#fb:qwen:1");
    expect(looksLikeSecret(feedbackToMemoryText(RECORD))).toBe(false);
  });

  it("clipFeedbackText collapses whitespace, redacts, and bounds length", () => {
    expect(clipFeedbackText("  a   b  ")).toBe("a b");
    expect(clipFeedbackText("x".repeat(500)).length).toBeLessThanOrEqual(280);
    expect(redactSecrets("token xai-abcdef0123456789")).toContain("[redacted:api-key]");
  });

  it("feedbackSearchText + summarizeFeedbackRecord are pure strings", () => {
    expect(typeof feedbackSearchText(RECORD)).toBe("string");
    expect(summarizeFeedbackRecord(RECORD)).toContain("retry:yes");
  });
});

describe("the one rule — feedback cannot retry, act, or finalize a run", () => {
  it("feedback cannot finalize a council run by itself", () => {
    // A run with feedbackNotes set but no review metadata must NOT finalize.
    const run: CouncilRun = {
      id: "run:coding:1",
      taskId: "task-1",
      kind: "coding",
      title: "a coding task",
      requestedAt: "2026-05-18T18:00:00.000Z",
      status: "finalized",
      turns: [
        {
          rail: "qwen",
          role: "Draft",
          stage: "draft",
          outputSummary: "drafted",
          verdict: "pending",
          reviewedBy: null,
          notes: "",
        },
      ],
      codexVerdict: "pending",
      finalDecision: "",
      feedbackNotes: "qwen was weak — see fb:qwen:1",
    };
    expect(validateCouncilRun(run).valid).toBe(false);
  });

  it("feedback.ts imports nothing from actions / approvals / action-gateway", () => {
    const src = readFileSync(join(__dirname, "feedback.ts"), "utf8");
    expect(src).not.toMatch(/from\s+["']\.\/actions["']/);
    expect(src).not.toMatch(/from\s+["']\.\/approvals["']/);
    expect(src).not.toMatch(/from\s+["']\.\/action-gateway["']/);
    expect(src).not.toMatch(/from\s+["']\.\/council-runtime["']/);
  });
});
