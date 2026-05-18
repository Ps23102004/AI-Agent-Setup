# PulseOS — Phase 16: AI Council Runtime Executor

Phase 14 gave PulseOS a record-and-display `CouncilRun`. Phase 15 gave it a
bounded local-model adapter. Phase 16 connects them: a **real council
executor** that takes a task, walks the routing matrix, invokes the local-model
steps for real, and assembles an **in-progress** `CouncilRun` for the operator
to review and finalize.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "model calls may only produce advisory CouncilRun records; no model output
  becomes an approval or action").
- **Posture:** real local-model turns; operator/web/infra turns recorded
  `pending`; the run is never `finalized` by the executor.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/council-runtime.ts` | The runtime — pure: roles, execution modes, run planning, assembly. |
| `lib/pulse/council-runtime.test.ts` | 20 tests. |
| `scripts/pulse-council-run.mjs` | `plan` / `run` CLI — the real executor. |
| `scripts/pulse-council-run.test.ts` | 11 parity + behaviour tests. |
| `components/observer/council-roles.tsx` | Read-only roles & lanes panel. |

## The 13 roles and 4 execution lanes

`COUNCIL_ROLES` fixes the role of each of the 13 council rails. Every rail's
routing step runs on one of four lanes:

| Lane | Rails | What the executor does |
|------|-------|------------------------|
| `local-auto` | qwen, deepseek, gemma, gptoss | **Invokes the model for real** (Phase 15 adapter). |
| `operator-review` | claude, codex | Records a `pending` turn — the operator performs it; nothing is auto-dispatched. |
| `web-gated` | chatgpt, gemini, grok | Records a `pending` turn — no live call. |
| `infra` | gitnexus, obsidian, nomic, phone | Records a `pending` context/notification turn. |

## The flow

```
task → routing (planRun) → local-model turns (invoked) +
       operator/web/infra turns (pending) → in-progress CouncilRun → council log
```

The executor produces a run with `status: "in-progress"`, `codexVerdict:
"pending"`, every turn `pending`. It **cannot** finalize: `validateCouncilRun`'s
Claude + Codex finalization gate is unreachable without the operator's review
metadata. A test asserts a forced `finalized` status is rejected.

## Strict boundaries (enforced structurally)

- No autonomous repo edit, no shell, no process spawn — the executor invokes
  models and writes one append-only `CouncilRun` to `.pulseos/`.
- The Claude and Codex steps are `operator-review`: recorded `pending`, never
  dispatched. The trust boundary stays with the operator.
- Web rails are never called. `council-runtime.ts` imports nothing from
  `approvals`, `actions`, or `action-gateway`.
- Every local invocation goes through the Phase 15 bounded adapter (timeout,
  output cap, redaction) and is logged to `.pulseos/model-invocations.jsonl`.

## Verification (2026-05-18)

- 267 tests pass (was 247; +20). `npm run build` compiles. Observer serves the
  executor's run.
- A **real** run executed: `coding` kind, `qwen2.5-coder:14b` invoked for the
  draft step, 3-turn in-progress `CouncilRun` recorded.

## STOP LINE

A fresh Codex review + Parth approval is required before: auto-dispatching the
Claude/Codex steps, calling a web provider, an autonomous run loop or scheduler,
or any path that finalizes a run without operator review. Until then the
executor invokes local models only and always stops at `in-progress`.
