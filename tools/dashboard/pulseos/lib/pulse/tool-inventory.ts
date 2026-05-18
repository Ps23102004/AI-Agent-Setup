/**
 * PulseOS — pure tool-inventory signal shaping.
 *
 * The read-only tool inventory (Phase 7) probes the AI-OS toolchain — GitNexus,
 * RuFlo, Octogent, OpenClaw, Ollama, Codex, Claude — with one-shot checks. The
 * I/O lives in `lib/server/signals.ts`; the *interpretation* of a check result
 * into an `InfraSignal` is pure and lives here — unit-testable, no React, no
 * I/O, client- and server-safe.
 */

import type { InfraSignal } from "./schema";

/**
 * Shape the Octogent inventory signal from a vendored-directory check.
 *
 * Octogent's config `healthCheck` is `null` — it exposes no documented health
 * endpoint — so this is a *presence* check, not a liveness probe (the same
 * convention as the `codex-cli` / `claude-cli` PATH signals). The `detail`
 * states this honestly: PulseOS never claims a liveness it did not measure.
 */
export function interpretOctogentSignal(vendored: boolean): InfraSignal {
  const id = "octogent";
  const label = "Octogent dashboard";
  return vendored
    ? {
        id,
        label,
        status: "ok",
        detail: "vendored · control surface — no health endpoint, liveness not probed",
      }
    : {
        id,
        label,
        status: "down",
        detail: "not vendored — tools/orchestration/octogent-dashboard absent",
      };
}
