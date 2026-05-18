import { server as gitnexusStatus } from "./servers/gitnexus-status.js";
import { server as localLlmRouter } from "./servers/local-llm-router.js";
import { server as obsidianMemory } from "./servers/obsidian-memory.js";
import { server as octogentStatus } from "./servers/octogent-status.js";
import { server as openclawStatus } from "./servers/openclaw-status.js";
import { server as pulsecoreStatus } from "./servers/pulsecore-status.js";
import { server as pulseosStatus } from "./servers/pulseos-status.js";
import { server as rufloStatus } from "./servers/ruflo-status.js";
import type { ServerDef } from "./lib/types.js";

/** All Phase 2D read-only MCP servers, keyed by server name. */
export const SERVERS: Record<string, ServerDef> = {
  "gitnexus-status": gitnexusStatus,
  "obsidian-memory": obsidianMemory,
  "pulsecore-status": pulsecoreStatus,
  "pulseos-status": pulseosStatus,
  "local-llm-router": localLlmRouter,
  "openclaw-status": openclawStatus,
  "ruflo-status": rufloStatus,
  "octogent-status": octogentStatus,
};
