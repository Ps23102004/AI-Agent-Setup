# PulseOS Phase 7 — Read-Only Tool Inventory Expansion

Phase 7 completes the one-shot infrastructure-signal inventory: it adds the
**Octogent** signal — the one tool in the Codex Phase-7 list that had no
read-only signal — so the Observer's signals strip covers the whole AI-OS
toolchain.

- **Builds on:** Phase 2 (the infrastructure-signals collectors).
- **Approval of record:** the Codex CLI remaining-roadmap review
  (`codex-review-remaining-roadmap.md`) — *"Add or refine one-shot signals for
  GitNexus, RuFlo, OctaAgent/Octogent, OpenClaw, Ollama, Codex, Claude. No
  subprocess execution from PulseOS, no watchers, no daemons."*
- **Status:** **Phase 7 COMPLETE — 2026-05-18.** Slices 1–2 implemented,
  tested, committed.
- **Date:** 2026-05-18.

## 1. The gap

Phase 2's `collectSignals()` probed six tools: GitNexus index, RuFlo daemon,
OpenClaw gateway, Codex CLI, Claude CLI, Ollama. Codex's Phase-7 inventory
names **seven** — the missing one is **Octogent**, the visual control surface
(`tools/orchestration/octogent-dashboard`). The Observer's signals strip had a
blind spot.

## 2. The Octogent signal

`collectSignals()` now returns a seventh `InfraSignal` — Octogent. The check is
deliberately minimal and honest:

- It is a **read-only directory-presence check** — does the vendored
  `tools/orchestration/octogent-dashboard` exist? No subprocess, no watcher, no
  daemon.
- Octogent's config `healthCheck` is `null` — it exposes no documented health
  endpoint — so PulseOS does **not** probe it. The signal is a *presence*
  check, the same convention as the `codex-cli` / `claude-cli` PATH signals.
- The `detail` says so explicitly: *"vendored · control surface — no health
  endpoint, liveness not probed"*. PulseOS never claims a liveness it did not
  measure (the README's honest-state rule).

## 3. Pure shaping vs. I/O

The result-shaping is **pure** and lives in the new `lib/pulse/tool-inventory.ts`
— `interpretOctogentSignal(vendored: boolean): InfraSignal`. The I/O wrapper
`octogentSignal()` stays in `lib/server/signals.ts`: it resolves the directory
and calls `existsSync`, then hands the boolean to the pure shaper.

This mirrors the established split — pure logic in `lib/pulse/`, I/O in
`lib/server/` — and makes the inventory logic unit-testable with relative
imports (no `@/` path-alias resolution needed under vitest).

`collectSignals()`'s return type — `Promise<InfraSignal[]>` — is unchanged, so
the `SignalsStrip` component renders the seventh card with **no component
change** (GitNexus impact on `collectSignals`: LOW).

## 4. Safety invariants (binding — all hold)

1. The Octogent check is a **single read-only `existsSync`** — no subprocess,
   no shell, no HTTP probe, no watcher, no daemon.
2. `interpretOctogentSignal` is **pure** — no I/O, no execution.
3. **No new write path, no new route.** The signal flows through the existing
   read-only `/api/observer` payload.
4. An infrastructure signal carries **no task identity** and never enters the
   event feed — it cannot be mistaken for, or become, an event.
5. PulseOS still **never invokes** Octogent or any tool — it observes only.
6. No new capability — the inventory grew by one *observation*.

## 5. Slices

1. **Octogent signal — DONE** (`7f78734`). `interpretOctogentSignal` in the new
   `lib/pulse/tool-inventory.ts`; `octogentSignal()` I/O wrapper in
   `signals.ts`; wired into `collectSignals()`. +3 vitest tests; verified live
   on `:4317` — 7 signals render.
2. **Docs — DONE.** This document.

## 6. Tests / build

`npm test` — 78 passing (was 75; +3 for `interpretOctogentSignal`). `npm run
build` clean. GitNexus: `collectSignals` impact LOW; `detect_changes` reported
MEDIUM only from line-shifted in-function consts — the array contract is
unchanged and the change is purely additive.

## 7. What Phase 7 does NOT do

No subprocess execution, no HTTP probe of an undocumented endpoint, no watcher,
no daemon, no action button. PulseOS does not start, stop, or drive Octogent —
it only records that the control surface is vendored. Next safe slice:
**Phase 8 — Research / Local-LLM Advisory Visibility**
(`codex-review-remaining-roadmap.md`) — then STOP before Phase 9.
