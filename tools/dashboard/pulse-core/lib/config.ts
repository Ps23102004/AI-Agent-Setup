import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Loose typing for pulse-core.config.json — fields are optional and forward-compatible. */
export interface PulseCoreConfig {
  version?: string;
  name?: string;
  description?: string;
  dashboard?: { port?: number; pollIntervalMs?: number };
  adapters?: Record<string, Record<string, unknown>>;
}

/**
 * Read pulse-core.config.json from the project root.
 * Never throws — a missing/broken config degrades to an empty object.
 */
export function loadConfig(): PulseCoreConfig {
  try {
    const file = join(process.cwd(), "pulse-core.config.json");
    return JSON.parse(readFileSync(file, "utf8")) as PulseCoreConfig;
  } catch (err) {
    console.warn("[pulsecore] could not load pulse-core.config.json:", (err as Error).message);
    return {};
  }
}

/** Adapter config block by name, always an object. */
export function adapterConfig(name: string): Record<string, unknown> {
  return loadConfig().adapters?.[name] ?? {};
}
