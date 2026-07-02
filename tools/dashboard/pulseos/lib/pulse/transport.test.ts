import { describe, expect, it } from "vitest";

import * as transportModule from "./transport";
import {
  AUDITED_OPENCLAW_PROBE,
  DEFAULT_TRANSPORT,
  NOTIFICATION_TEMPLATES,
  TEMPLATE_KEYS,
  TRANSPORT_READINESS,
  dryRunTransport,
  evaluateTransportReadiness,
  formatRenderedLine,
  renderTemplate,
  validateRendered,
  type OpenClawProbe,
} from "./transport";

/** A probe with every gate green — used to prove real-send is STILL unavailable. */
const ALL_GREEN_PROBE: OpenClawProbe = {
  cliPresent: true,
  configPresent: true,
  version: "2026.9.0",
  canonicalBuild: true,
  fullDiskAccess: true,
  gatewayReachable: true,
  imessageHealthy: true,
};

describe("templates — the 8 workflow message templates", () => {
  it("defines exactly 8 templates, each keyed by its own key", () => {
    expect(TEMPLATE_KEYS).toHaveLength(8);
    for (const key of TEMPLATE_KEYS) {
      expect(NOTIFICATION_TEMPLATES[key].key).toBe(key);
    }
  });

  it("renders every template deterministically and within bounds", () => {
    for (const key of TEMPLATE_KEYS) {
      const a = renderTemplate(key, { taskId: "task-1", detail: "a detail" });
      const b = renderTemplate(key, { taskId: "task-1", detail: "a detail" });
      expect(a).toEqual(b); // deterministic
      expect(a.title.length).toBeGreaterThan(0);
      expect(a.body.length).toBeGreaterThan(0);
      expect(a.templateKey).toBe(key);
    }
  });

  it("tests-failed and approval-needed render as attention priority", () => {
    expect(renderTemplate("tests-failed", { taskId: "t", detail: "d" }).priority).toBe(
      "attention",
    );
    expect(renderTemplate("approval-needed", { taskId: "t", detail: "d" }).priority).toBe(
      "attention",
    );
    expect(renderTemplate("task-started", { taskId: "t", detail: "d" }).priority).toBe("normal");
  });

  it("clips an over-long detail into the body cap", () => {
    const rendered = renderTemplate("task-completed", {
      taskId: "t",
      detail: "x".repeat(500),
    });
    expect(rendered.body.length).toBeLessThanOrEqual(240);
  });

  it("formatRenderedLine tags attention with [!] and normal with [ ]", () => {
    const failed = renderTemplate("tests-failed", { taskId: "task-9", detail: "boom" });
    const started = renderTemplate("task-started", { taskId: "task-9", detail: "go" });
    expect(formatRenderedLine(failed)).toMatch(/^\[!\]/);
    expect(formatRenderedLine(started)).toMatch(/^\[ \]/);
    expect(formatRenderedLine(failed)).toContain("task-9");
  });
});

describe("dryRunTransport — dry-run only, transmits nothing", () => {
  it("is the default transport and runs in dry-run mode", () => {
    expect(DEFAULT_TRANSPORT).toBe(dryRunTransport);
    expect(dryRunTransport.mode).toBe("dry-run");
  });

  it("deliver() returns delivered:false and the rendered text", () => {
    const rendered = renderTemplate("task-completed", { taskId: "t", detail: "done" });
    const delivery = dryRunTransport.deliver(rendered);
    expect(delivery.delivered).toBe(false);
    expect(delivery.mode).toBe("dry-run");
    expect(delivery.transport).toBe("mock");
    expect(delivery.renderedText).toBe(formatRenderedLine(rendered));
    expect(delivery.note).toMatch(/nothing was sent/);
  });

  it("exposes no send/transmit/dispatch surface — outbound is structurally absent", () => {
    const t = dryRunTransport as Record<string, unknown>;
    expect(t.send).toBeUndefined();
    expect(t.transmit).toBeUndefined();
    expect(t.dispatch).toBeUndefined();
    expect(t.post).toBeUndefined();
  });

  it("a real-send / live transport mode is not representable", () => {
    // The only TransportMode value is "dry-run"; "live" is a type error. This
    // asserts it at runtime too — no exported transport runs in any other mode.
    expect(dryRunTransport.mode).toBe("dry-run");
    expect(DEFAULT_TRANSPORT.mode).toBe("dry-run");
  });
});

describe("no inbound — the transport module exports no reader/parser", () => {
  it("exports nothing that reads, parses, or receives", () => {
    for (const name of Object.keys(transportModule)) {
      expect(name.toLowerCase()).not.toMatch(/reply|inbound|incoming|receive|parsecommand|listen/);
    }
  });
});

describe("evaluateTransportReadiness — OpenClaw readiness detection", () => {
  it("handles an absent OpenClaw CLI", () => {
    const r = evaluateTransportReadiness({
      cliPresent: false,
      configPresent: false,
      canonicalBuild: false,
      fullDiskAccess: false,
      gatewayReachable: false,
      imessageHealthy: false,
    });
    expect(r.gates.find((g) => g.label === "Hermes (OpenClaw) CLI present")?.met).toBe(false);
    expect(r.realSendAvailable).toBe(false);
  });

  it("reports the stale 2026.2.3-1 global build as non-canonical", () => {
    const gate = TRANSPORT_READINESS.gates.find((g) =>
      /canonical/i.test(g.label),
    );
    expect(gate?.met).toBe(false);
    expect(gate?.note).toContain("2026.2.3-1");
  });

  it("real send stays unavailable even when EVERY probe gate is green", () => {
    const r = evaluateTransportReadiness(ALL_GREEN_PROBE);
    // probe-driven gates are all met...
    expect(r.gates.filter((g) => /OpenClaw|Gateway|iMessage/i.test(g.label)).every((g) => g.met)).toBe(
      true,
    );
    // ...but Parth approval + Codex review are human gates, never probe-met:
    expect(r.realSendAvailable).toBe(false);
    expect(r.mode).toBe("dry-run");
    expect(r.gates.some((g) => /Parth approval/i.test(g.label) && !g.met)).toBe(true);
    expect(r.gates.some((g) => /Codex review/i.test(g.label) && !g.met)).toBe(true);
  });

  it("TRANSPORT_READINESS is dry-run, inbound disabled, send unavailable", () => {
    expect(TRANSPORT_READINESS.mode).toBe("dry-run");
    expect(TRANSPORT_READINESS.realSendAvailable).toBe(false);
    expect(TRANSPORT_READINESS.inboundEnabled).toBe(false);
  });

  it("the audited probe reflects the honest 2026-05-18 local facts", () => {
    expect(AUDITED_OPENCLAW_PROBE.canonicalBuild).toBe(false);
    expect(AUDITED_OPENCLAW_PROBE.fullDiskAccess).toBe(false);
  });
});

describe("validateRendered — the outbound-only guard", () => {
  const good = renderTemplate("task-completed", { taskId: "task-x", detail: "all done" });

  it("accepts a well-formed rendered notification", () => {
    expect(validateRendered(good).valid).toBe(true);
  });

  it("rejects forbidden inbound/imperative/secret keys", () => {
    for (const key of ["reply", "command", "inbound", "webhook", "token"]) {
      expect(validateRendered({ ...good, [key]: "x" }).valid).toBe(false);
    }
  });

  it("rejects an unknown template key and an over-long body", () => {
    expect(validateRendered({ ...good, templateKey: "ship-it" }).valid).toBe(false);
    expect(validateRendered({ ...good, body: "x".repeat(241) }).valid).toBe(false);
  });
});
