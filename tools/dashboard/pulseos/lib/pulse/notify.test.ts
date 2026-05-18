import { describe, expect, it } from "vitest";

import type { PulseEvent } from "./schema";
import {
  FORBIDDEN_NOTIFICATION_KEYS,
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_READINESS,
  checkpointKind,
  deriveNotifications,
  formatNotificationLine,
  mockNotifier,
  notificationPriority,
  validateNotificationRecord,
} from "./notify";

/** A well-formed PulseEvent with overridable fields. */
function event(overrides: Partial<PulseEvent> = {}): PulseEvent {
  return {
    id: "evt-1",
    seq: 0,
    ts: "2026-05-18T10:00:00Z",
    type: "task.created",
    task_id: "task-x",
    rail: "claude",
    summary: "a checkpoint summary",
    severity: "info",
    payload: {},
    ...overrides,
  };
}

describe("checkpointKind — the 5 checkpoints, and only those, notify", () => {
  it("maps each of the 5 checkpoint event types to a kind", () => {
    expect(checkpointKind(event({ type: "task.created" }))).toBe("task-start");
    expect(checkpointKind(event({ type: "codex.plan.ready" }))).toBe("checkpoint");
    expect(checkpointKind(event({ type: "test.passed" }))).toBe("checkpoint");
    expect(checkpointKind(event({ type: "test.failed" }))).toBe("blocked");
    expect(checkpointKind(event({ type: "human.approval.required" }))).toBe(
      "approval-required",
    );
    expect(checkpointKind(event({ type: "task.completed" }))).toBe("completion");
  });

  it("notifies on a HIGH/CRITICAL gitnexus.analysis but not a low-risk one", () => {
    expect(
      checkpointKind(event({ type: "gitnexus.analysis", payload: { risk: "high" } })),
    ).toBe("blocked");
    expect(
      checkpointKind(event({ type: "gitnexus.analysis", payload: { risk: "critical" } })),
    ).toBe("blocked");
    expect(
      checkpointKind(event({ type: "gitnexus.analysis", payload: { risk: "low" } })),
    ).toBeNull();
    expect(checkpointKind(event({ type: "gitnexus.analysis", payload: {} }))).toBeNull();
  });

  it("never notifies on noise events — the anti-spam rule", () => {
    for (const type of [
      "agent.started",
      "agent.message",
      "agent.handoff",
      "file.touched",
      "claude.execution.started",
      "test.started",
      "phone.report.sent",
      "memory.updated",
    ] as const) {
      expect(checkpointKind(event({ type }))).toBeNull();
    }
  });
});

describe("notificationPriority", () => {
  it("blocked and approval-required are attention-grade; the rest are normal", () => {
    expect(notificationPriority("blocked")).toBe("attention");
    expect(notificationPriority("approval-required")).toBe("attention");
    expect(notificationPriority("task-start")).toBe("normal");
    expect(notificationPriority("checkpoint")).toBe("normal");
    expect(notificationPriority("completion")).toBe("normal");
  });
});

describe("deriveNotifications", () => {
  it("produces one record per checkpoint event, newest-first", () => {
    const events: PulseEvent[] = [
      event({ id: "e0", seq: 0, ts: "2026-05-18T09:00:00Z", type: "task.created" }),
      event({ id: "e1", seq: 1, ts: "2026-05-18T09:01:00Z", type: "agent.started" }),
      event({ id: "e2", seq: 2, ts: "2026-05-18T09:02:00Z", type: "task.completed" }),
    ];
    const notes = deriveNotifications(events);
    expect(notes).toHaveLength(2); // agent.started produced nothing
    expect(notes[0].sourceEventId).toBe("e2"); // newest first
    expect(notes[1].sourceEventId).toBe("e0");
    expect(notes[0].id).toBe("ntf:e2");
  });

  it("carries provenance and no inbound/imperative field", () => {
    const [note] = deriveNotifications([event({ id: "e9", type: "task.completed" })]);
    expect(note.sourceEventId).toBe("e9");
    expect(note.channel).toBe("mock");
    expect(Object.keys(note)).toEqual(
      expect.arrayContaining(["id", "kind", "taskId", "sourceEventId", "ts", "title", "body", "priority", "channel"]),
    );
    // no command/reply/action/recipient leaked into the record
    expect(note).not.toHaveProperty("command");
    expect(note).not.toHaveProperty("reply");
    expect(note).not.toHaveProperty("action");
  });

  it("clips an over-long event summary to the body cap", () => {
    const long = "x".repeat(NOTIFICATION_BODY_MAX + 50);
    const [note] = deriveNotifications([event({ summary: long, type: "task.created" })]);
    expect(note.body.length).toBeLessThanOrEqual(NOTIFICATION_BODY_MAX);
  });

  it("returns nothing for an all-noise log", () => {
    expect(deriveNotifications([event({ type: "file.touched" })])).toEqual([]);
  });
});

describe("formatNotificationLine", () => {
  it("renders a bounded single line, attention-tagged for attention kinds", () => {
    const [blocked] = deriveNotifications([event({ type: "test.failed" })]);
    const [start] = deriveNotifications([event({ type: "task.created" })]);
    expect(formatNotificationLine(blocked)).toMatch(/^\[!\]/);
    expect(formatNotificationLine(start)).toMatch(/^\[ \]/);
    expect(formatNotificationLine(blocked)).toContain("task-x");
  });
});

describe("mockNotifier — dry-run only, transmits nothing", () => {
  it("dryRun returns transmitted:false and the rendered text", () => {
    const [note] = deriveNotifications([event({ type: "task.completed" })]);
    const delivery = mockNotifier.dryRun(note);
    expect(delivery.transmitted).toBe(false);
    expect(delivery.channel ?? mockNotifier.channel).toBe("mock");
    expect(delivery.renderedText).toBe(formatNotificationLine(note));
    expect(delivery.note).toMatch(/nothing was sent/);
  });

  it("exposes no send method — outbound is structurally absent", () => {
    expect(mockNotifier.channel).toBe("mock");
    expect((mockNotifier as Record<string, unknown>).send).toBeUndefined();
    expect((mockNotifier as Record<string, unknown>).transmit).toBeUndefined();
  });
});

describe("NOTIFICATION_READINESS — honest, deliberately not ready", () => {
  it("reports send and inbound disabled, with every gate unmet", () => {
    expect(NOTIFICATION_READINESS.sendEnabled).toBe(false);
    expect(NOTIFICATION_READINESS.inboundEnabled).toBe(false);
    expect(NOTIFICATION_READINESS.channel).toBe("mock");
    expect(NOTIFICATION_READINESS.gates.length).toBeGreaterThan(0);
    expect(NOTIFICATION_READINESS.gates.every((g) => g.met === false)).toBe(true);
  });

  it("names Parth approval as a gate", () => {
    expect(
      NOTIFICATION_READINESS.gates.some((g) => /Parth approval/i.test(g.label)),
    ).toBe(true);
  });
});

describe("validateNotificationRecord — the outbound-only guard", () => {
  const good = {
    id: "ntf:e1",
    kind: "completion",
    taskId: "task-x",
    sourceEventId: "e1",
    ts: "2026-05-18T10:00:00Z",
    title: "# Done",
    body: "task completed",
    priority: "normal",
    channel: "mock",
  };

  it("accepts a well-formed outbound-only record", () => {
    expect(validateNotificationRecord(good).valid).toBe(true);
  });

  it("rejects every forbidden inbound/imperative/secret key", () => {
    for (const key of FORBIDDEN_NOTIFICATION_KEYS) {
      const result = validateNotificationRecord({ ...good, [key]: "x" });
      expect(result.valid).toBe(false);
    }
  });

  it("rejects a non-mock channel", () => {
    expect(validateNotificationRecord({ ...good, channel: "imessage" }).valid).toBe(false);
  });

  it("rejects a bad kind, a bad timestamp, and an over-long body", () => {
    expect(validateNotificationRecord({ ...good, kind: "ship-it" }).valid).toBe(false);
    expect(validateNotificationRecord({ ...good, ts: "not-a-date" }).valid).toBe(false);
    expect(
      validateNotificationRecord({ ...good, body: "x".repeat(NOTIFICATION_BODY_MAX + 1) }).valid,
    ).toBe(false);
  });
});
