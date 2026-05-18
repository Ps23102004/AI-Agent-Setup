import { describe, expect, it } from "vitest";

import { buildGrant, GENESIS_HASH, type ApprovalGrant } from "./approval-bridge";
import {
  CONTROLLED_ACTIONS,
  CONTROLLED_ACTION_IDS,
  CONTROL_RESULT_KEYS,
  FORBIDDEN_CONTROL_KEYS,
  evaluateActionGate,
  isControlledAction,
  parseControlLog,
  resolveControlledAction,
  validateControlledActionResult,
  type ControlledActionResult,
} from "./controlled-actions";

const NOW = "2026-05-18T19:30:00.000Z";

/** A valid, active grant for `git-status`. */
function grantFor(actionId: string, expiresAt = "2026-05-18T20:30:00.000Z"): ApprovalGrant {
  return buildGrant(
    {
      id: "grant:ctl",
      approvalId: "appr:1",
      taskId: "task-19",
      requestedAction: actionId,
      target: "the working tree",
      scope: "single-action",
      risk: "low",
      operator: "parth",
      grantedAt: "2026-05-18T19:00:00.000Z",
      expiresAt,
    },
    GENESIS_HASH,
  );
}

const VALID_RESULT: ControlledActionResult = {
  id: "ctl:1",
  actionId: "git-status",
  commandLine: "git status --short --branch",
  status: "dry-run",
  exitCode: null,
  outputSummary: "",
  grantId: null,
  detail: "previewed",
  durationMs: 0,
  ranAt: NOW,
};

describe("the allowlist — 5 non-destructive controlled actions", () => {
  it("has exactly 5 entries, each keyed by its own id", () => {
    expect(CONTROLLED_ACTION_IDS).toHaveLength(5);
    for (const id of CONTROLLED_ACTION_IDS) {
      expect(CONTROLLED_ACTIONS[id].id).toBe(id);
    }
  });

  it("every allowlisted action is non-destructive and reversible", () => {
    for (const id of CONTROLLED_ACTION_IDS) {
      const spec = CONTROLLED_ACTIONS[id];
      expect(spec.destructive).toBe(false);
      expect(spec.reversible).toBe(true);
      expect(spec.rollbackNote.length).toBeGreaterThan(0);
    }
  });

  it("no allowlisted action is a git push or a destructive command", () => {
    for (const id of CONTROLLED_ACTION_IDS) {
      const spec = CONTROLLED_ACTIONS[id];
      const line = `${spec.command} ${spec.args.join(" ")}`;
      expect(line).not.toMatch(/push|--force|-f\b|reset|rm |clean|drop/);
    }
  });

  it("isControlledAction / resolveControlledAction gate on the allowlist", () => {
    expect(isControlledAction("git-status")).toBe(true);
    expect(isControlledAction("rm-rf")).toBe(false);
    expect(resolveControlledAction("npm-test")?.command).toBe("npm");
    expect(resolveControlledAction("anything")).toBeNull();
  });
});

describe("evaluateActionGate — allowlist, kill switch, approval", () => {
  it("rejects an action not on the allowlist", () => {
    const d = evaluateActionGate({
      actionId: "curl-evil",
      killSwitchEngaged: false,
      execute: true,
      grant: grantFor("curl-evil"),
      nowIso: NOW,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toContain("allowlist");
  });

  it("blocks every action when the kill switch is engaged", () => {
    const d = evaluateActionGate({
      actionId: "git-status",
      killSwitchEngaged: true,
      execute: true,
      grant: grantFor("git-status"),
      nowIso: NOW,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toContain("kill switch");
  });

  it("a dry run is never an execution — allowed:false, mode dry-run", () => {
    const d = evaluateActionGate({
      actionId: "git-status",
      killSwitchEngaged: false,
      execute: false,
      grant: null,
      nowIso: NOW,
    });
    expect(d.allowed).toBe(false);
    expect(d.mode).toBe("dry-run");
  });

  it("rejects a real run with no grant", () => {
    const d = evaluateActionGate({
      actionId: "git-status",
      killSwitchEngaged: false,
      execute: true,
      grant: null,
      nowIso: NOW,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toContain("no approval grant");
  });

  it("rejects a grant whose requestedAction does not match", () => {
    const d = evaluateActionGate({
      actionId: "git-status",
      killSwitchEngaged: false,
      execute: true,
      grant: grantFor("npm-test"),
      nowIso: NOW,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toContain("mismatch");
  });

  it("rejects an expired grant", () => {
    const d = evaluateActionGate({
      actionId: "git-status",
      killSwitchEngaged: false,
      execute: true,
      grant: grantFor("git-status", "2026-05-18T19:15:00.000Z"),
      nowIso: NOW,
    });
    expect(d.allowed).toBe(false);
    expect(d.reason).toContain("expired");
  });

  it("authorises a real run only when every gate is clear", () => {
    const d = evaluateActionGate({
      actionId: "git-status",
      killSwitchEngaged: false,
      execute: true,
      grant: grantFor("git-status"),
      nowIso: NOW,
    });
    expect(d.allowed).toBe(true);
    expect(d.mode).toBe("execute");
  });
});

describe("validateControlledActionResult — shape + guards", () => {
  it("accepts a well-formed result", () => {
    expect(validateControlledActionResult(VALID_RESULT).valid).toBe(true);
  });

  it("rejects a non-allowlisted actionId", () => {
    expect(validateControlledActionResult({ ...VALID_RESULT, actionId: "evil" }).valid).toBe(false);
  });

  it("rejects a forbidden command/argv/secret key", () => {
    for (const key of ["command", "argv", "shell", "token"]) {
      expect(validateControlledActionResult({ ...VALID_RESULT, [key]: "x" }).valid).toBe(false);
    }
    expect(FORBIDDEN_CONTROL_KEYS).toContain("argv");
    expect(CONTROL_RESULT_KEYS).toHaveLength(10);
  });

  it("rejects an unknown status", () => {
    expect(validateControlledActionResult({ ...VALID_RESULT, status: "running" }).valid).toBe(false);
  });
});

describe("parseControlLog — lenient JSONL parsing", () => {
  it("keeps valid results and skips junk", () => {
    const log = [
      JSON.stringify(VALID_RESULT),
      "not json",
      JSON.stringify({ ...VALID_RESULT, id: "ctl:2", actionId: "evil" }),
      JSON.stringify({ ...VALID_RESULT, id: "ctl:3" }),
    ].join("\n");
    expect(parseControlLog(log).map((r) => r.id)).toEqual(["ctl:1", "ctl:3"]);
  });
});
