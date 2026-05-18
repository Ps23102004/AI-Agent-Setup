import { describe, expect, it } from "vitest";

import { COUNCIL_RAILS } from "./council";
import {
  TENTACLES,
  TENTACLE_IDS,
  deriveTentacleActivity,
  isTentacle,
  summarizeTentacles,
  type NeuralCounts,
} from "./neural-ui";

const ZERO: NeuralCounts = {
  modelInvocations: 0,
  councilRuns: 0,
  phoneSends: 0,
  controlResults: 0,
  approvalGrants: 0,
};

describe("the 8 tentacles", () => {
  it("defines exactly 8, each keyed by its own id", () => {
    expect(TENTACLE_IDS).toHaveLength(8);
    for (const id of TENTACLE_IDS) {
      expect(TENTACLES[id].id).toBe(id);
      expect(COUNCIL_RAILS).toContain(TENTACLES[id].councilRail);
    }
  });

  it("declares the named 8 — planner..visualizer", () => {
    expect([...TENTACLE_IDS]).toEqual([
      "planner",
      "coder",
      "critic",
      "researcher",
      "memory",
      "notifier",
      "validator",
      "visualizer",
    ]);
  });

  it("every tentacle has an honest real/simulated capability", () => {
    for (const id of TENTACLE_IDS) {
      expect(["real", "simulated"]).toContain(TENTACLES[id].capability);
    }
    // Researcher (gated Tier-3 web rails) is honestly simulated; memory is
    // real — Phase 22 shipped semantic retrieval over repo-local knowledge.
    expect(TENTACLES.researcher.capability).toBe("simulated");
    expect(TENTACLES.memory.capability).toBe("real");
    expect(TENTACLES.coder.capability).toBe("real");
  });

  it("isTentacle gates on the 8", () => {
    expect(isTentacle("planner")).toBe(true);
    expect(isTentacle("octopus")).toBe(false);
  });
});

describe("deriveTentacleActivity", () => {
  it("with zero counts, only the visualizer is live", () => {
    const states = deriveTentacleActivity(ZERO);
    expect(states.filter((s) => s.live).map((s) => s.tentacle.id)).toEqual(["visualizer"]);
  });

  it("maps payload counts to the right tentacles", () => {
    const states = deriveTentacleActivity({
      modelInvocations: 3,
      councilRuns: 1,
      phoneSends: 2,
      controlResults: 4,
      approvalGrants: 1,
    });
    const byId = Object.fromEntries(states.map((s) => [s.tentacle.id, s]));
    expect(byId.planner.activity).toBe(1);
    expect(byId.coder.activity).toBe(3);
    expect(byId.critic.activity).toBe(3);
    expect(byId.notifier.activity).toBe(2);
    expect(byId.validator.activity).toBe(4);
  });

  it("a simulated tentacle always has zero activity", () => {
    const states = deriveTentacleActivity({
      modelInvocations: 9,
      councilRuns: 9,
      phoneSends: 9,
      controlResults: 9,
      approvalGrants: 9,
    });
    const byId = Object.fromEntries(states.map((s) => [s.tentacle.id, s]));
    // researcher is simulated — zero activity by construction.
    expect(byId.researcher.activity).toBe(0);
    expect(byId.researcher.live).toBe(false);
    // memory is real but carries no payload count to map — still zero here.
    expect(byId.memory.activity).toBe(0);
  });
});

describe("summarizeTentacles", () => {
  it("counts real / simulated / live", () => {
    const s = summarizeTentacles(deriveTentacleActivity(ZERO));
    expect(s.total).toBe(8);
    expect(s.real).toBe(7);
    expect(s.simulated).toBe(1);
    expect(s.live).toBe(1);
  });
});
