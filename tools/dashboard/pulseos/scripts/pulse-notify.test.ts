import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  NOTIFICATION_BODY_MAX as TS_BODY_MAX,
  NOTIFICATION_KINDS as TS_KINDS,
  NOTIFICATION_TITLE_MAX as TS_TITLE_MAX,
  checkpointKind as tsCheckpointKind,
  deriveNotifications as tsDerive,
  formatNotificationLine as tsFormat,
} from "../lib/pulse/notify";
import type { PulseEvent } from "../lib/pulse/schema";
import {
  TEMPLATE_KEYS as TS_TEMPLATE_KEYS,
  formatRenderedLine as tsFormatRendered,
  renderTemplate as tsRenderTemplate,
} from "../lib/pulse/transport";
import {
  LOCAL_LOG_PATH,
  NOTIFICATION_BODY_MAX,
  NOTIFICATION_KINDS,
  NOTIFICATION_TITLE_MAX,
  TEMPLATE_KEYS,
  checkpointKind,
  deriveNotifications,
  formatNotificationLine,
  formatRenderedLine,
  renderTemplate,
} from "./pulse-notify.mjs";

/** Every line of the curated fixture, parsed (the 1 malformed line included). */
const FIXTURE_EVENTS: PulseEvent[] = readFileSync(
  fileURLToPath(new URL("../lib/pulse/fixtures/events.jsonl", import.meta.url)),
  "utf8",
)
  .split(/\r?\n/)
  .filter((l) => l.trim().length > 0)
  .map((l) => JSON.parse(l) as PulseEvent);

describe("pulse-notify ↔ notify.ts parity (drift fails here)", () => {
  it("notification kinds and bounds match the canonical module", () => {
    expect([...NOTIFICATION_KINDS].sort()).toEqual([...TS_KINDS].sort());
    expect(NOTIFICATION_TITLE_MAX).toBe(TS_TITLE_MAX);
    expect(NOTIFICATION_BODY_MAX).toBe(TS_BODY_MAX);
  });

  it("checkpointKind agrees on every fixture event", () => {
    for (const e of FIXTURE_EVENTS) {
      expect(checkpointKind(e)).toBe(tsCheckpointKind(e));
    }
  });

  it("deriveNotifications produces an identical result", () => {
    expect(deriveNotifications(FIXTURE_EVENTS)).toEqual(tsDerive(FIXTURE_EVENTS));
  });

  it("formatNotificationLine renders identically", () => {
    for (const record of tsDerive(FIXTURE_EVENTS)) {
      expect(formatNotificationLine(record)).toBe(tsFormat(record));
    }
  });
});

describe("pulse-notify ↔ transport.ts template parity (drift fails here)", () => {
  it("template keys match the canonical transport module", () => {
    expect([...TEMPLATE_KEYS].sort()).toEqual([...TS_TEMPLATE_KEYS].sort());
  });

  it("renderTemplate produces an identical result for every template", () => {
    for (const key of TS_TEMPLATE_KEYS) {
      const ctx = { taskId: "task-demo", detail: "a detail line" };
      expect(renderTemplate(key, ctx)).toEqual(tsRenderTemplate(key, ctx));
    }
  });

  it("formatRenderedLine renders identically for every template", () => {
    for (const key of TS_TEMPLATE_KEYS) {
      const rendered = tsRenderTemplate(key, { taskId: "t", detail: "d" });
      expect(formatRenderedLine(rendered)).toBe(tsFormatRendered(rendered));
    }
  });
});

describe("pulse-notify — dry-run derivation", () => {
  it("derives the 6 checkpoint notifications from the curated fixture", () => {
    const notes = deriveNotifications(FIXTURE_EVENTS);
    expect(notes).toHaveLength(6);
    // task-start, blocked (HIGH gitnexus), checkpoint x2, approval, completion
    const kinds = notes.map((n) => n.kind).sort();
    expect(kinds).toEqual(
      ["approval-required", "blocked", "checkpoint", "checkpoint", "completion", "task-start"].sort(),
    );
  });

  it("never produces a record with an inbound/imperative field", () => {
    for (const note of deriveNotifications(FIXTURE_EVENTS)) {
      expect(note).not.toHaveProperty("command");
      expect(note).not.toHaveProperty("reply");
      expect(note).not.toHaveProperty("action");
      expect(note).not.toHaveProperty("recipient");
      expect(note.channel).toBe("mock");
    }
  });

  it("points the local-log path at the git-ignored .pulseos dir", () => {
    // The CLI only ever reads — this asserts it reads from the expected
    // bounded location, never an arbitrary path.
    expect(LOCAL_LOG_PATH).toMatch(/[/\\]\.pulseos[/\\]events\.jsonl$/);
  });
});
