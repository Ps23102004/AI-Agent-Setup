import { describe, expect, it } from "vitest";

import {
  OCTOGENT_API_URL,
  OCTOGENT_WEB_URL,
  parseTerminalSnapshots,
  summarizeOctogent,
  unreachableOctogent,
} from "./octogent";

/** A snapshot body shaped like the real `GET /api/terminal-snapshots`. */
const REAL_SNAPSHOT = [
  {
    terminalId: "terminal-1",
    label: "terminal-1",
    state: "stale",
    lifecycleState: "running",
    tentacleId: "__octoboss__",
    tentacleName: "Octogent Terminal 1",
    workspaceMode: "worktree",
  },
  {
    terminalId: "terminal-2",
    label: "terminal-2",
    lifecycleState: "stale",
    tentacleId: "__octoboss__",
    tentacleName: "Octogent Terminal 2",
    workspaceMode: "shared",
  },
];

describe("unreachableOctogent — nothing is faked", () => {
  it("reports unreachable with empty terminals", () => {
    const s = unreachableOctogent("connection refused");
    expect(s.dataSource).toBe("unreachable");
    expect(s.reachable).toBe(false);
    expect(s.terminals).toEqual([]);
    expect(s.note).toContain("connection refused");
    // The URLs are still shown even when unreachable.
    expect(s.webUrl).toBe(OCTOGENT_WEB_URL);
    expect(s.apiUrl).toBe(OCTOGENT_API_URL);
  });
});

describe("parseTerminalSnapshots — the real API body", () => {
  it("parses real terminals and counts tentacles + running", () => {
    const s = parseTerminalSnapshots(REAL_SNAPSHOT);
    expect(s.dataSource).toBe("real");
    expect(s.reachable).toBe(true);
    expect(s.terminals).toHaveLength(2);
    expect(s.tentacleCount).toBe(1);
    expect(s.runningCount).toBe(1);
    expect(s.terminals[0].lifecycleState).toBe("running");
  });

  it("falls back to `state` when `lifecycleState` is absent", () => {
    const s = parseTerminalSnapshots([{ terminalId: "t", state: "exited" }]);
    expect(s.terminals[0].lifecycleState).toBe("exited");
  });

  it("a non-array body is a reachable API with zero terminals — not faked", () => {
    const s = parseTerminalSnapshots({ not: "an array" });
    expect(s.dataSource).toBe("real");
    expect(s.terminals).toEqual([]);
  });

  it("skips entries with no terminalId", () => {
    const s = parseTerminalSnapshots([{ label: "no id" }, { terminalId: "ok" }]);
    expect(s.terminals.map((t) => t.terminalId)).toEqual(["ok"]);
  });
});

describe("summarizeOctogent", () => {
  it("summarizes a live Octogent", () => {
    expect(summarizeOctogent(parseTerminalSnapshots(REAL_SNAPSHOT))).toContain("Octogent live");
  });

  it("summarizes an unreachable Octogent honestly", () => {
    expect(summarizeOctogent(unreachableOctogent("no answer"))).toContain("unreachable");
  });
});
