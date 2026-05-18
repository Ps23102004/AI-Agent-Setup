# PulseOS — Phase 23: Supervised End-to-End Demo

Phase 23 is one safe, supervised, local-only walkthrough that exercises every
capability built in Phases 15–22, in order — the capstone of the 15–23 run.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "demo must be local-only, supervised, non-public, and stoppable; no push").
- **Posture:** local-only, supervised, non-destructive, stoppable.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/demo.ts` | The demo model — pure: `DemoStep` / `DemoRun`, the 12-step plan, validation. |
| `lib/pulse/demo.test.ts` | 14 tests. |
| `scripts/pulse-demo.mjs` | `run` / `list` CLI — the 12-step orchestrator. |
| `scripts/pulse-demo.test.ts` | 11 parity + behaviour tests. |
| `components/observer/demo-timeline.tsx` | Read-only demo-timeline panel. |
| `lib/server/observer-source.ts` | Adds `demoRuns` to the Observer payload. |

## The 12-step walkthrough

```
task → routing → model output → Claude review → Codex review → Octogent →
GitNexus → tests → memory → notification preview → approval → safe action
```

Each step does the **real** thing where it is safe:

| Step | What it does |
|------|--------------|
| task | Defines the demo task. |
| routing | `planRun("coding")` — the council route. |
| model-output | A real, bounded `qwen2.5-coder:14b` call (Phase 15). |
| claude-review | Records the operator-review step (Phase 16). |
| codex-review | References the Codex review gate. |
| octogent | Reads the live Octogent API — unreachable is shown, never faked. |
| gitnexus | Notes the GitNexus repo graph. |
| tests | Confirms the vitest suite. |
| memory | A real cited retrieval from the Phase 22 index. |
| notification | A dry-run outbound notification preview (Phase 17). |
| approval | Records a hash-chained `ApprovalGrant` (Phase 18). |
| safe-action | A **dry-run** controlled `git-status` (Phase 19) — honours the kill switch. |

## Supervised, local-only, non-destructive — structural

- The operator runs `pulse-demo run`. It is a sequential script — **stoppable**
  with Ctrl-C.
- The action step is a **dry-run** controlled action; with `--execute` never
  passed, nothing runs. If the kill switch is engaged, the step is `blocked`.
- It **pushes nothing**, deletes nothing, opens no inbound channel, and exposes
  nothing publicly. It writes only append-only `.pulseos` records.
- `FORBIDDEN_DEMO_KEYS` includes `push` — a demo record can never carry it.

## Verification (2026-05-18)

- 410 tests pass (was 394; +16). `npm run build` compiles. Observer serves the
  `demoRuns`.
- The demo ran end-to-end: **all 12 steps ran — 10 completed, 2 preview**. A
  real `qwen` call (144 chars, 9.9 s), the live Octogent API (2 terminals), a
  real cited memory retrieval, a dry-run notification, a recorded approval
  grant, and a dry-run `git-status` controlled action. No push.

## STOP LINE

The demo's action step is a dry-run by design. A real controlled-action
execution remains a separate, explicit operator step (`pulse-control run
--execute --grant …`). Nothing in Phase 23 changes the Phase 15–22 STOP LINES.
