# PulseOS — Codex CLI Review: Phases 10–12 Implementation

A real Codex CLI review of the **bounded, safe implementation plan** for
PulseOS Phase 10 (approval capture), Phase 11 (controlled action gateway
design), and Phase 12 (safe execution prototype), with Codex as Tier-1
planner / reviewer. **Not simulated.**

- **Command:** `codex -m gpt-5.5 -c model_reasoning_effort=high -c sandbox_mode="read-only" exec`
- **Codex:** `OpenAI Codex v0.130.0`, model `gpt-5.5`, reasoning effort high,
  read-only sandbox, approval `never`, exit 0.
- **Session id:** `019e3b96-68b6-71e0-ae4f-c109b9a6be1f`
- **Date:** 2026-05-18
- **Prompt:** review + approve a bounded safe plan for Phases 10–12 — local
  mock approval ledger, read-only dashboard status, docs/specs, and the three
  whitelisted no-op demo actions (`emit_event`, `dry_run_notification_preview`,
  `record_mock_decision`); forbid arbitrary shell, destructive file/git
  actions, push, real phone, browser automation, public exposure, daemons,
  autonomous loops, and command-running dashboard buttons.

## Verdict (summary)

**Approved**, with one correction Codex applied to the build: **`emit_event`
is not a pure no-op if it appends to `.pulseos/events.jsonl`** — it is a local
telemetry write. The build resolves this by implementing `emit_event` as
**dry-run validation only** (it validates a candidate event through the
existing emitter path and returns the verdict; it appends nothing) — the
strictly-safer of the two options Codex offered, keeping it a true no-op.

Codex confirmed Phases 10–12, as scoped, are **SAFE NOW** under this bounded
review, classified the scope item-by-item, and re-affirmed: **do not expand
the 15-type `PulseEvent` schema** (HIGH risk — verified again via GitNexus).
The action lifecycle lives in `.pulseos/action-results.jsonl`, never as new
event types.

## How this review is used

This Codex plan is the **approval of record** for the Phase 10 approval-capture
ledger, the Phase 11 action-gateway design, and the Phase 12 safe-execution
prototype built in this session — strictly within the bounds below. It is
**not** an approval for: any action beyond the three demo actions, any
`PulseEvent` schema change, real phone send/inbound, shell, git push, browser
automation, daemons, or dashboard action buttons. Build docs:
`22-phase-10-approval-capture.md`, `23-phase-11-action-gateway-design.md`,
`24-phase-12-safe-execution-prototype.md`.

---

## Codex output (verbatim)

Approved with one correction: `emit_event` is not a pure no-op if it appends to `.pulseos/events.jsonl`. It is safe only as a constrained local telemetry-log action using the existing `pulse-emit` validation path. Do not call it a no-op in docs unless it only previews validation.

GitNexus grounding: `Observer` impact is LOW, `loadObserverPayloadLive` impact is LOW, `emit` impact is LOW, but `PulseEvent` remains HIGH risk. Do not expand the 15-type event schema.

**Safety Classification**
| Scope item | Classification |
|---|---|
| Phase 10 `ApprovalIntent` separate type | SAFE NOW |
| `.pulseos/approval-ledger.jsonl` append-only mock ledger | SAFE NOW |
| CLI create/approve/reject mock approval intent | SAFE NOW, local-only |
| Read-only dashboard approval queue/status | SAFE NOW |
| Approval validation forbidden keys | SAFE NOW |
| Approval causing execution by itself | FORBIDDEN |
| Phase 11 docs/spec | SAFE NOW |
| `ActionRequest` / `ActionResult` pure types | SAFE NOW |
| Allowlist-only action registry | SAFE NOW |
| Unknown-action rejection tests | SAFE NOW |
| Phase 12 executor for only 3 demo actions | SAFE NOW under this bounded review |
| Any action beyond the 3 demo actions | NEEDS PARTH APPROVAL |
| Any `PulseEvent` schema expansion | NEEDS PARTH APPROVAL, HIGH risk |
| Real phone send/inbound, shell, git push, browser automation, daemons | FORBIDDEN |

**Implementation Plan**
1. Docs:
   - Add/update `docs/ai-os/pulseos/21-phase-10-12-boundaries.md`.
   - Add phase build docs if desired:
     - `22-phase-10-approval-capture.md`
     - `23-phase-11-action-gateway-design.md`
     - `24-phase-12-safe-execution-prototype.md`

2. Phase 10:
   - `tools/dashboard/pulseos/lib/pulse/approval.ts`
     - Define `ApprovalIntent`.
     - Validate fields: `id`, `task_id`, `requested_action`, `summary`, `risk`, `status`, `created_at`, `decided_at?`, `decided_by?`.
     - Reject extra/forbidden keys: `command`, `shell`, `token`, `secret`, `password`, `apiKey`, `privateKey`, plus lower-case aliases.
     - Parse/reduce append-only JSONL snapshots to latest status by `id`.
   - `tools/dashboard/pulseos/scripts/pulse-approval.mjs`
     - `create`
     - `decide --status approved|rejected`
     - optional `expire`
     - Writes only `.pulseos/approval-ledger.jsonl`.
     - No subprocess, network, shell, route, or dashboard write.
   - `components/observer/approval-status.tsx`
     - Read-only queue/status panel.
   - Extend `lib/server/observer-source.ts` only to read approval ledger and expose it in GET payload.

3. Phase 11:
   - `lib/pulse/action.ts` or split into:
     - `action-schema.ts`
     - `action-registry.ts`
   - Define `ActionRequest`, `ActionResult`, `ActionType`.
   - Registry must reject unknown actions before validation/execution.
   - No executor side effects in Phase 11 except pure validation tests.

4. Phase 12:
   - `lib/pulse/action-executor.ts`
     - Requires matching approved `ApprovalIntent`.
     - Blocks `pending`, `rejected`, `expired`, missing, mismatched, malformed, or forbidden payload approvals.
     - Executes only allowlisted demo actions.
   - `scripts/pulse-action.mjs`
     - Manual CLI only.
     - Writes result records to `.pulseos/action-results.jsonl`.
   - `components/observer/action-results.tsx`
     - Read-only status panel.
   - No dashboard buttons that run actions.

**Allowed Actions**
| Action | Exact semantics |
|---|---|
| `dry_run_notification_preview` | Derives/renders mock notification preview with `mockNotifier.dryRun`; sends nothing; writes only action result. |
| `record_mock_decision` | Appends a demo/mock approval decision only; cannot approve the same action request that authorizes it; writes only approval ledger/result logs. |
| `emit_event` | Either dry-run validate only, or append one current-schema `PulseEvent` via existing emitter validation. No schema expansion, no forbidden payload keys, no lifecycle event types. |

**PulseEvent Lifecycle Decision**
Current 15 event types do **not** cleanly fit action lifecycle events. Do not overload `agent.message` or expand `PulseEvent`.

Safe alternative: record action lifecycle only in `.pulseos/action-results.jsonl`, then show it in the read-only dashboard action-results panel.

**Required Tests**
Phase 10:
- Valid approval accepted.
- Forbidden keys rejected.
- Unknown extra keys rejected.
- Pending cannot have `decided_at`.
- Approved/rejected require `decided_at` and `decided_by`.
- Ledger reducer chooses latest append-only snapshot.
- Dashboard panel renders pending/approved/rejected/expired.

Phase 11:
- Unknown action rejected.
- Only 3 action types are registered.
- Forbidden payload keys rejected.
- Registry has no shell/network/git/browser capability.
- Action types do not modify `PulseEvent`.

Phase 12:
- Cannot execute without approval.
- Cannot execute pending/rejected/expired approval.
- Cannot execute mismatched approval/action.
- Cannot execute unknown action.
- Cannot execute forbidden payload.
- Approved demo action succeeds.
- Result is logged.
- Dashboard renders action results.
- `npm test`, `npm run build`, then `gitnexus_detect_changes()` before commit.

**Stop Conditions**
Stop immediately if implementation introduces:
- `exec`, `spawn`, PTY, shell command strings, arbitrary command runner.
- Network send, OpenClaw/iMessage send, inbound parser, phone reply handling.
- Git write/push/reset/checkout actions.
- Browser automation.
- Public route/exposure.
- Dashboard action buttons.
- Daemon, watcher, scheduler, autonomous loop.
- `PulseEvent` schema changes.
- GitNexus HIGH/CRITICAL impact not explicitly approved.

**Finish Line**
Done means: docs updated, local mock approval ledger working, allowlist registry present, safe demo executor limited to the three actions, read-only approval/action panels render, all negative tests pass, `npm test` and `npm run build` are green, GitNexus change detection matches the intended scope, and there is no push.

---

## Build deviations from Codex's plan (operator notes)

- **`emit_event` is dry-run-validate-only.** Per Codex's correction, the build
  implements `emit_event` as the strictly-safer option: it validates a
  candidate event through the emitter validation path and returns the verdict;
  it **appends nothing** to `.pulseos/events.jsonl`. It is therefore a true
  no-op and is documented as such. (`pulse-emit` remains the only event-log
  writer, manual and separate.)
- **File names:** Codex's plan said `approval.ts` / `action.ts` /
  `action-executor.ts`. The build uses `approvals.ts`, `actions.ts`, and folds
  the executor into `action-gateway.ts` for cohesion — content and contract
  unchanged. CLIs: `pulse-approval.mjs`, `pulse-action.mjs`. Panels:
  `approval-status.tsx`, `action-results.tsx`.
