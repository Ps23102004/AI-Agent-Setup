import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

import type { ServerDef } from "./types.js";

/**
 * Assert every tool in a server is read-only. Throws on violation — a
 * non-read-only tool can never be registered, listed, or called. This is the
 * structural enforcement of the Phase 2D "read-only only" contract.
 */
export function assertReadOnly(def: ServerDef): void {
  for (const tool of def.tools) {
    if (tool.kind !== "read-only") {
      throw new Error(
        `ai-os-mcp: refusing to register non-read-only tool "${tool.name}" in server "${def.name}"`,
      );
    }
  }
}

/** Build an MCP `Server` from a ServerDef and run it over stdio. */
export async function runServer(def: ServerDef): Promise<void> {
  assertReadOnly(def);

  const server = new Server(
    { name: def.name, version: def.version },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: def.tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const tool = def.tools.find((t) => t.name === request.params.name);
    if (!tool) {
      // Unknown tool — fail closed. No side effect.
      return {
        content: [{ type: "text" as const, text: `error: unknown tool "${request.params.name}"` }],
        isError: true,
      };
    }
    try {
      const result = await tool.handler(request.params.arguments ?? {});
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    } catch (err) {
      return {
        content: [{ type: "text" as const, text: `error: ${(err as Error).message}` }],
        isError: true,
      };
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
}
