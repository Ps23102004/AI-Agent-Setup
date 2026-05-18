/** JSON-Schema-ish input schema for an MCP tool (object type only). */
export interface ToolInputSchema {
  type: "object";
  properties?: Record<string, unknown>;
  required?: string[];
}

/**
 * A read-only MCP tool. `kind` is a structural guarantee: the server factory
 * (`assertReadOnly`) refuses to register anything whose kind is not
 * "read-only", so a mutating tool can never reach the wire.
 */
export interface ReadOnlyTool {
  name: string;
  kind: "read-only";
  description: string;
  inputSchema: ToolInputSchema;
  handler: (args: Record<string, unknown>) => Promise<unknown>;
}

export interface ServerDef {
  name: string;
  version: string;
  tools: ReadOnlyTool[];
}

/** Input schema for a tool that takes no arguments. */
export const NO_ARGS: ToolInputSchema = { type: "object", properties: {} };
