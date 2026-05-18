# PulseOS — Phase 20: Neural UI + Octogent Integration

Phase 20 upgrades the PulseOS canvas into a neural-style view — 8 named
tentacles, the model rails, live handoff activity — and integrates the real,
separately-running **Octogent** orchestration surface as a read-only source.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "UI remains a commandless observatory; no hidden action buttons; connect only
  to an already-running local Octogent API — no auto-start, no PTY spawn, no
  terminal write, no WebSocket command path").
- **Posture:** commandless observatory; Octogent is read-only.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/octogent.ts` | Octogent shapes + the snapshot parser — pure. |
| `lib/pulse/octogent.test.ts` | 9 tests. |
| `lib/server/octogent.ts` | `collectOctogent` — the one read-only API probe. |
| `lib/pulse/neural-ui.ts` | The 8 tentacles + live-activity derivation — pure. |
| `lib/pulse/neural-ui.test.ts` | 13 tests. |
| `components/observer/octogent-panel.tsx` | Read-only Octogent state panel. |
| `components/observer/neural-rails.tsx` | The neural-UI canvas — tentacles, model rails. |
| `lib/server/observer-source.ts` | Adds `octogent` to the live Observer payload. |

## Octogent — the real path

PulseOS reads the **already-running** local Octogent:

- **Web UI:** `http://localhost:5173` (shown as a link in the panel).
- **API:** `http://127.0.0.1:8787` — `collectOctogent` does ONE read-only
  `GET /api/terminal-snapshots`, with a 2.5 s timeout, and parses the terminals.
- **Graph source:** the live API response (terminals, lifecycle states,
  tentacle ids). Verified 2026-05-18: `dataSource: real`, 2 terminals read live.
- **No fixture fallback.** When the API does not answer, the panel says
  `unreachable` and shows nothing fabricated — Octogent state is never faked.

PulseOS never starts Octogent, spawns a PTY, writes a terminal, or opens a
WebSocket command path. `collectOctogent` is `GET`-only and fail-closed.

## The neural UI — 8 tentacles

`planner` · `coder` · `critic` · `researcher` · `memory` · `notifier` ·
`validator` · `visualizer`

Each tentacle declares a **`capability`** marker shown verbatim on the canvas:

- **real** (6) — `planner` (council runtime), `coder` / `critic` (model
  adapters), `notifier` (phone dispatch), `validator` (controlled actions),
  `visualizer` (the dashboard).
- **simulated** (2) — `researcher` (web rails gated) and `memory` (Phase 22).

`deriveTentacleActivity` maps the live payload counts onto the tentacles; a
tentacle with activity **pulses** (animated). The model rails show the 4 local
adapter models. The Octogent handoff line shows the live Octogent terminal
count, or `unreachable`.

## Commandless — structural

The Observer page exposes no run button, no dispatch, no action control —
Phase 20 adds only display components. The safety rail now also shows the
Phase 19 **kill-switch state**. The real CLIs (`pulse-*`) stay the only way to
make anything happen, and they are operator-invoked.

## Verification (2026-05-18)

- 351 tests pass (was 336; +15). `npm run build` compiles. Observer serves the
  live Octogent state.
- The Octogent API was probed live: `real`, reachable, 2 terminals,
  1 tentacle — read from `http://127.0.0.1:8787`.

## STOP LINE

A fresh Codex review + Parth approval is required before: any Octogent write
(create/stop/kill a terminal), any WebSocket attach, or adding an action
control to the dashboard. Until then PulseOS reads Octogent and renders.
