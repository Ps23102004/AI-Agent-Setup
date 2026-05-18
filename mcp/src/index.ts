#!/usr/bin/env node
import { runServer } from "./lib/readonly-server.js";
import { SERVERS } from "./registry.js";

/**
 * Entrypoint — `ai-os-mcp <server>` runs one read-only MCP server over stdio.
 * Phase 2D: every server is read-only; the factory rejects any other kind.
 */
async function main(): Promise<void> {
  const name = process.argv[2];
  if (!name || !(name in SERVERS)) {
    process.stderr.write(
      "ai-os-mcp — read-only MCP servers (Phase 2D)\n" +
        "usage: ai-os-mcp <server>\n" +
        `servers: ${Object.keys(SERVERS).join(", ")}\n`,
    );
    process.exit(name ? 1 : 0);
  }
  await runServer(SERVERS[name]);
}

main().catch((err: unknown) => {
  process.stderr.write(`ai-os-mcp fatal: ${(err as Error).message}\n`);
  process.exit(1);
});
