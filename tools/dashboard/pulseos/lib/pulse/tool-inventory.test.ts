import { describe, expect, it } from "vitest";

import { interpretOctogentSignal } from "./tool-inventory";

describe("interpretOctogentSignal", () => {
  it("reports `ok` when the Octogent control surface is vendored", () => {
    const s = interpretOctogentSignal(true);
    expect(s.id).toBe("octogent");
    expect(s.label).toBe("Octogent dashboard");
    expect(s.status).toBe("ok");
    expect(s.detail).toMatch(/vendored/);
  });

  it("reports `down` when Octogent is not vendored", () => {
    const s = interpretOctogentSignal(false);
    expect(s.status).toBe("down");
    expect(s.detail).toMatch(/not vendored/);
  });

  it("never claims a liveness it did not probe", () => {
    // Octogent exposes no health endpoint — the signal is a presence check,
    // and the detail must say so rather than imply the service is live.
    expect(interpretOctogentSignal(true).detail).toMatch(/not probed/);
  });
});
