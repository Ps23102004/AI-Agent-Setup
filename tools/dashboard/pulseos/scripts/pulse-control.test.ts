import { describe, expect, it } from "vitest";

import { buildGrant, GENESIS_HASH } from "../lib/pulse/approval-bridge";
import {
  CONTROLLED_ACTIONS as TS_ACTIONS,
  CONTROLLED_ACTION_IDS as TS_IDS,
  CONTROL_RESULT_KEYS as TS_KEYS,
  CONTROL_STATUSES as TS_STATUSES,
  FORBIDDEN_CONTROL_KEYS as TS_FORBIDDEN,
  evaluateActionGate as tsGate,
  validateControlledActionResult as tsValidate,
} from "../lib/pulse/controlled-actions";
import {
  CONTROLLED_ACTIONS,
  CONTROLLED_ACTION_IDS,
  CONTROL_LOG_PATH,
  CONTROL_RESULT_KEYS,
  CONTROL_STATUSES,
  FORBIDDEN_CONTROL_KEYS,
  KILL_SWITCH_PATH,
  appendControlResult,
  evaluateActionGate,
  validateControlledActionResult,
} from "./pulse-control.mjs";

const NOW = "2026-05-18T19:30:00.000Z";
const GRANT = buildGrant(
  {
    id: "grant:ctl",
    approvalId: "appr:1",
    taskId: "task-19",
    requestedAction: "git-status",
    target: "the working tree",
    scope: "single-action",
    risk: "low",
    operator: "parth",
    grantedAt: "2026-05-18T19:00:00.000Z",
    expiresAt: "2026-05-18T20:30:00.000Z",
  },
  GENESIS_HASH,
);

describe("pulse-control ↔ controlled-actions.ts parity (drift fails here)", () => {
  it("ids, statuses, keys, forbidden keys, and the allowlist match", () => {
    expect([...CONTROLLED_ACTION_IDS].sort()).toEqual([...TS_IDS].sort());
    expect([...CONTROL_STATUSES].sort()).toEqual([...TS_STATUSES].sort());
    expect([...CONTROL_RESULT_KEYS].sort()).toEqual([...TS_KEYS].sort());
    expect([...FORBIDDEN_CONTROL_KEYS].sort()).toEqual([...TS_FORBIDDEN].sort());
    expect(CONTROLLED_ACTIONS).toEqual(TS_ACTIONS);
  });

  it("evaluateActionGate agrees with the canonical module", () => {
    const cases = [
      { actionId: "git-status", killSwitchEngaged: false, execute: false, grant: null, nowIso: NOW },
      { actionId: "git-status", killSwitchEngaged: true, execute: true, grant: GRANT, nowIso: NOW },
      { actionId: "git-status", killSwitchEngaged: false, execute: true, grant: null, nowIso: NOW },
      { actionId: "git-status", killSwitchEngaged: false, execute: true, grant: GRANT, nowIso: NOW },
      { actionId: "evil", killSwitchEngaged: false, execute: true, grant: GRANT, nowIso: NOW },
    ];
    for (const c of cases) {
      expect(evaluateActionGate(c)).toEqual(tsGate(c));
    }
  });

  it("validateControlledActionResult agrees on valid and invalid records", () => {
    const ok = {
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
    const cases: unknown[] = [ok, { ...ok, actionId: "evil" }, { ...ok, argv: "x" }, null];
    for (const c of cases) {
      expect(validateControlledActionResult(c).valid).toBe(tsValidate(c).valid);
    }
  });
});

describe("pulse-control — gate + safety", () => {
  it("only authorises a real run when execute + a matching active grant clear", () => {
    expect(
      evaluateActionGate({ actionId: "git-status", killSwitchEngaged: false, execute: true, grant: GRANT, nowIso: NOW }).allowed,
    ).toBe(true);
  });

  it("never authorises a run when the kill switch is engaged", () => {
    for (const id of CONTROLLED_ACTION_IDS) {
      const d = evaluateActionGate({
        actionId: id,
        killSwitchEngaged: true,
        execute: true,
        grant: { ...GRANT, requestedAction: id },
        nowIso: NOW,
      });
      expect(d.allowed).toBe(false);
    }
  });

  it("every allowlisted command is shell-free argv and non-destructive", () => {
    for (const id of CONTROLLED_ACTION_IDS) {
      const s = CONTROLLED_ACTIONS[id];
      expect(Array.isArray(s.args)).toBe(true);
      expect(s.destructive).toBe(false);
      expect(`${s.command} ${s.args.join(" ")}`).not.toMatch(/push|--force|reset|rm /);
    }
  });

  it("points the kill switch + control log at the git-ignored .pulseos dir", () => {
    expect(KILL_SWITCH_PATH).toMatch(/[/\\]\.pulseos[/\\]KILL$/);
    expect(CONTROL_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]control-log\.jsonl$/);
  });

  it("appendControlResult refuses a path outside .pulseos/", () => {
    const result = {
      id: "ctl:1",
      actionId: "git-status",
      commandLine: "git status",
      status: "dry-run",
      exitCode: null,
      outputSummary: "",
      grantId: null,
      detail: "x",
      durationMs: 0,
      ranAt: NOW,
    };
    expect(() => appendControlResult(result, "/tmp/escape.jsonl")).toThrow(/outside/);
  });
});
