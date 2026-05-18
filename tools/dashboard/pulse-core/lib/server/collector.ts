import { getEventBus } from "./event-bus";
import { GitNexusAdapter } from "./gitnexus";
import { ObsidianAdapter } from "./obsidian";
import { OctogentAdapter } from "./octogent";
import { OllamaAdapter } from "./ollama";
import { OpenClawAdapter } from "./openclaw";
import { PulseOsAdapter } from "./pulseos";
import { RufloAdapter } from "./ruflo";

export interface Collectors {
  gitnexus: GitNexusAdapter;
  openclaw: OpenClawAdapter;
  ruflo: RufloAdapter;
  octogent: OctogentAdapter;
  ollama: OllamaAdapter;
  obsidian: ObsidianAdapter;
  pulseos: PulseOsAdapter;
}

const COLLECTORS_KEY = Symbol.for("pulsecore.collectors");
const BOOT_KEY = Symbol.for("pulsecore.booted");

export function getCollectors(): Collectors {
  const g = globalThis as unknown as Record<symbol, Collectors | undefined>;
  if (!g[COLLECTORS_KEY]) {
    g[COLLECTORS_KEY] = {
      gitnexus: new GitNexusAdapter(),
      openclaw: new OpenClawAdapter(),
      ruflo: new RufloAdapter(),
      octogent: new OctogentAdapter(),
      ollama: new OllamaAdapter(),
      obsidian: new ObsidianAdapter(),
      pulseos: new PulseOsAdapter(),
    };
  }
  return g[COLLECTORS_KEY] as Collectors;
}

/**
 * Idempotently start all read-only adapters. Called lazily from the API routes
 * on the first request (PulseCore does not use an instrumentation hook).
 */
export function bootstrapCollectors(): void {
  const g = globalThis as unknown as Record<symbol, boolean | undefined>;
  if (g[BOOT_KEY]) return;
  g[BOOT_KEY] = true;
  const c = getCollectors();
  c.gitnexus.start();
  c.openclaw.start();
  c.ruflo.start();
  c.octogent.start();
  c.ollama.start();
  c.obsidian.start();
  c.pulseos.start();
  getEventBus().publish({
    source: "task-queue",
    level: "info",
    kind: "system",
    message: "PulseCore orchestration collectors started",
  });
}

export { getEventBus } from "./event-bus";
