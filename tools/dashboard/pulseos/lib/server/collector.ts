import { getEventBus } from "./event-bus";
import { getGitNexusCollector } from "./gitnexus";
import { getOpenClawClient } from "./openclaw";
import { getRufloAdapter } from "./ruflo";

// globalThis-scoped guard so bootstrap runs exactly once per server process,
// even though the API route modules may load separate copies of this module.
const BOOT_KEY = Symbol.for("pulseos.collectorsBooted");

/**
 * Idempotently start the orchestration core: the event bus plus the GitNexus,
 * RuFlo, and OpenClaw collectors. Called lazily from the API routes on the
 * first request. Each getX() lazily constructs and starts its singleton.
 */
export function bootstrapCollectors(): void {
  const g = globalThis as unknown as Record<symbol, boolean | undefined>;
  if (g[BOOT_KEY]) return;
  g[BOOT_KEY] = true;
  getEventBus();
  getGitNexusCollector();
  getRufloAdapter();
  getOpenClawClient();
  getEventBus().publish({
    source: "pulseos",
    level: "info",
    kind: "system",
    message: "orchestration collectors started",
  });
}

export { getEventBus } from "./event-bus";
export { getGitNexusCollector } from "./gitnexus";
export { getOpenClawClient } from "./openclaw";
export { getRufloAdapter } from "./ruflo";
