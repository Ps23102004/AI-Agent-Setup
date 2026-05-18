import assert from "node:assert/strict";
import test from "node:test";

import { assertReadOnly } from "./lib/readonly-server.js";
import type { ServerDef } from "./lib/types.js";
import { SERVERS } from "./registry.js";

test("every server exposes only read-only tools", () => {
  for (const [name, def] of Object.entries(SERVERS)) {
    assert.ok(def.tools.length > 0, `${name} has at least one tool`);
    for (const tool of def.tools) {
      assert.equal(tool.kind, "read-only", `${tool.name} must be read-only`);
    }
    assert.doesNotThrow(() => assertReadOnly(def), `${name} passes the read-only guard`);
  }
});

test("assertReadOnly fails closed on a non-read-only tool", () => {
  const bad: ServerDef = {
    name: "bad",
    version: "0",
    tools: [
      {
        name: "bad.tool",
        // deliberately invalid kind — proves the guard rejects non-read-only tools
        kind: "action" as unknown as "read-only",
        description: "",
        inputSchema: { type: "object", properties: {} },
        handler: async () => ({}),
      },
    ],
  };
  assert.throws(() => assertReadOnly(bad), /non-read-only/);
});

test("no tool name contains a mutation verb", () => {
  const banned = /(^|[.\-_])(write|create|update|delete|run|exec|send|dispatch|kill|start|stop|set|post|put)([.\-_]|$)/i;
  for (const def of Object.values(SERVERS)) {
    for (const tool of def.tools) {
      assert.ok(!banned.test(tool.name), `${tool.name} has no mutation verb`);
    }
  }
});
