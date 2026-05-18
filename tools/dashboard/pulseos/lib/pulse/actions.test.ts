import { describe, expect, it } from "vitest";

import {
  ACTION_REGISTRY,
  ACTION_TYPES,
  FORBIDDEN_ACTION_PARAM_KEYS,
  type ActionType,
  isAllowedAction,
  validateActionRequest,
} from "./actions";
import { PULSE_EVENT_TYPES } from "./schema";

/** A well-formed ActionRequest with overridable fields. */
function request(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "act-1",
    task_id: "task-x",
    approval_id: "appr-1",
    action: "emit_event",
    params: { note: "demo" },
    requested_at: "2026-05-18T10:00:00Z",
    ...overrides,
  };
}

describe("ACTION_REGISTRY — the allowlist", () => {
  it("registers exactly the 3 demo action types — nothing else", () => {
    expect(Object.keys(ACTION_REGISTRY).sort()).toEqual([...ACTION_TYPES].sort());
    expect(ACTION_TYPES).toHaveLength(3);
  });

  it("every registered action is a no-op — sideEffect 'none'", () => {
    for (const spec of Object.values(ACTION_REGISTRY)) {
      expect(spec.sideEffect).toBe("none");
    }
  });

  it("the registry exposes no shell/network/git/browser capability", () => {
    // The registry is metadata only — no handler, no executor, no I/O symbol.
    // Each spec is a plain { type, label, sideEffect, semantics } object.
    for (const spec of Object.values(ACTION_REGISTRY)) {
      expect(Object.keys(spec).sort()).toEqual(["label", "semantics", "sideEffect", "type"]);
      expect(typeof spec.semantics).toBe("string");
    }
  });

  it("action types are a SEPARATE vocabulary from PulseEvent — schema unchanged", () => {
    const eventTypes = new Set<string>(PULSE_EVENT_TYPES);
    for (const action of ACTION_TYPES) {
      expect(eventTypes.has(action)).toBe(false);
    }
  });
});

describe("isAllowedAction — the allowlist gate", () => {
  it("accepts the 3 allowlisted actions", () => {
    for (const a of ACTION_TYPES) expect(isAllowedAction(a)).toBe(true);
  });

  it("rejects any unknown action", () => {
    for (const name of ["rm_rf", "run_shell", "git_push", "open_browser", "", "Emit_Event"]) {
      expect(isAllowedAction(name)).toBe(false);
    }
  });
});

describe("validateActionRequest", () => {
  it("accepts a well-formed request", () => {
    expect(validateActionRequest(request()).valid).toBe(true);
  });

  it("rejects every forbidden imperative/authority/secret param key", () => {
    for (const key of FORBIDDEN_ACTION_PARAM_KEYS) {
      const result = validateActionRequest(request({ params: { [key]: "x" } }));
      expect(result.valid).toBe(false);
    }
  });

  it("rejects a non-scalar param value", () => {
    expect(validateActionRequest(request({ params: { nested: { a: 1 } } })).valid).toBe(false);
    expect(validateActionRequest(request({ params: { list: [1, 2] } })).valid).toBe(false);
  });

  it("rejects an unknown top-level key and a missing field", () => {
    expect(validateActionRequest(request({ surprise: "x" })).valid).toBe(false);
    const r = request();
    delete (r as Record<string, unknown>).approval_id;
    expect(validateActionRequest(r).valid).toBe(false);
  });

  it("does NOT itself reject an unknown action name — that is the gateway's gate", () => {
    // Shape is valid; isAllowedAction is what rejects an unknown action, so the
    // gateway can record an explicit rejected ActionResult.
    const result = validateActionRequest(request({ action: "rm_rf" }));
    expect(result.valid).toBe(true);
    expect(isAllowedAction("rm_rf")).toBe(false);
  });
});

describe("ACTION_TYPES type-safety", () => {
  it("each type is a registry key", () => {
    for (const t of ACTION_TYPES) {
      const spec = ACTION_REGISTRY[t as ActionType];
      expect(spec.type).toBe(t);
    }
  });
});
