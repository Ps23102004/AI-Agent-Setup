# PulseOS Phase 12 — Safe Action Execution Prototype

Phase 12 is the **safe execution prototype** — the first time PulseOS *runs*
anything. It runs **only** the three allowlisted no-op demo actions, **only**
behind an `approved` `ApprovalIntent`, and **only** from the manual
`pulse-action` CLI. Every demo action is a pure no-op: it produces a
description and nothing else.

- **Builds on:** Phase 10 (`22-phase-10-approval-capture.md`, the approval
  ledger) + Phase 11 (`23-phase-11-action-gateway-design.md`, the gateway
  design + allowlist registry).
- **Approval of record:** the Codex CLI Phase 10–12 implementation review
  (`codex-review-phases-10-12-implementation.md`) — *"Phase 12 executor for
  only 3 demo actions — SAFE NOW under this bounded review."*
- **Status:** **Phase 12 COMPLETE — 2026-05-18.** Implemented, tested,
  committed, verified end-to-end.
- **Date:** 2026-05-18.

## 1. The gateway, executing

`runAction(request, approvals, ranAt)` (`lib/pulse/action-gateway.ts`) is the
executor. It is **pure and deterministic** — `ranAt` is passed in, not read
from the clock — so every gate is unit-testable. It runs a demo action only
when **all four gates** clear, in order:

1. **Shape + param guard** — `validateActionRequest`: only the 6
   `ActionRequest` fields, scalar-only params, no forbidden imperative/
   authority/secret param keys.
2. **Allowlist gate** — `isAllowedAction`: the action must be one of the three
   registry types. An unknown action is rejected here.
3. **Approval gate** — there must be an `ApprovalIntent` whose `id` matches
   `approval_id`, whose `status` is `approved`, and whose `requested_action`
   matches the request's `action`. `pending` / `rejected` / `expired` /
   missing / mismatched all block execution.
4. **Demo handler** — a pure no-op that produces a `detail` string.

A request that fails any gate yields a `rejected` `ActionResult` **with the
reason**. Nothing is ever silently dropped.

## 2. The three demo actions — all pure no-ops

| Action | What it does | What it does NOT do |
|--------|--------------|---------------------|
| `emit_event` | Dry-run validate: reports that the params would form an emittable event. | Appends nothing — `pulse-emit` stays the only event-log writer. |
| `dry_run_notification_preview` | Renders a one-line mock notification summary. | Sends nothing — no channel, no OpenClaw, no network. |
| `record_mock_decision` | Describes a mock approval decision for a demo. | Writes nothing to the approval ledger; **cannot** decide the approval that authorised it (self-authorisation guard). |

Each handler is a pure function of `request.params` — no I/O, no command, no
side effect. `emit_event` is **dry-run-validate-only** (per Codex's correction:
it is a true no-op precisely because it appends nothing).

## 3. What the prototype writes — and only there

`runAction` itself writes nothing — it returns an `ActionResult`. The
`pulse-action` CLI appends that one result to `.pulseos/action-results.jsonl`
(git-ignored, path-bounded to `.pulseos/`, like every other PulseOS log). That
is the **only** thing Phase 12 writes. There is no side effect outside the
`.pulseos/` logs — no shell, no network, no git, no other file.

## 4. The CLI

`scripts/pulse-action.mjs` (`npm run action`):

- `run --task <id> --approval <id> --action <name> [--params '<json>'] [--id <id>]`
  — reads the approval ledger, builds an `ActionRequest`, runs the gateway,
  appends the `ActionResult`.
- `list` — prints the action-results log.

It runs no subprocess, opens no network connection, and writes only
`.pulseos/action-results.jsonl`. Its gateway logic **mirrors**
`action-gateway.ts` + `actions.ts`; the parity test (`pulse-action.test.ts`)
runs both over the full decision matrix and fails CI on drift.

## 5. The read-only panel

`components/observer/action-results.tsx` renders the action-results log below
the approval queue — each run with a `completed`/`rejected` pill, the action,
the detail, and the request/approval ids. **There is no run button** — the
dashboard displays results; it executes nothing. The panel reads the existing
`/api/observer` payload (`ObserverPayload.actionResults`).

## 6. Safety invariants (binding — all hold)

1. **No execution without approval.** The approval gate blocks any request
   without a matching `approved` `ApprovalIntent`.
2. **No execution of an unknown action.** The allowlist gate blocks anything
   not in the 3-entry registry — there is no arbitrary command runner.
3. **No arbitrary shell, no `exec`/`spawn`, no PTY, no network, no git.** The
   demo handlers are pure string-producers; the gateway is a pure function.
4. **No side effect outside `.pulseos/`.** The only write is one `ActionResult`
   line appended by the CLI to the git-ignored results log.
5. **No `PulseEvent` change.** `ActionRequest`/`ActionResult` are separate
   types; the action lifecycle never enters the 15-type event schema.
6. **No dashboard run button, no route, no daemon, no autonomous loop.**

## 7. Tests / build

`npm test` — **154 passing** (was 137; +17 — 12 for the gateway, 5 for the CLI
+ parity). `npm run build` — clean. Verified end-to-end on the CLI:
`emit_event` behind an approved approval → `completed` (nothing appended); an
unknown `rm_rf` → `rejected` (allowlist gate); a missing approval → `rejected`
(approval gate); all three recorded to `.pulseos/action-results.jsonl`.

## 8. STOP — the prototype boundary

Phase 12 is the **safe prototype** and it stops here. It runs three no-op demo
actions and nothing else. What stays **blocked and Parth-gated**:

- any action class beyond the three no-op demo actions;
- any non-no-op action (real side effects);
- a real action gateway with runtime identity, runtime kill switch, and scope
  tokens as runtime artefacts;
- real phone send / inbound, shell execution, git actions, browser automation;
- any dashboard button that runs an action;
- any daemon, watcher, scheduler, or autonomous loop;
- any `PulseEvent` schema change.

Each of those is a separate, explicit decision for Parth, gated by a fresh
Codex review — the AI-OS Phase-6 Action-Layer Safety Model.
