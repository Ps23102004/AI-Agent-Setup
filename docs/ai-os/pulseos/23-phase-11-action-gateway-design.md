# PulseOS Phase 11 — Controlled Action Gateway Design

Phase 11 defines the **controlled action gateway** — the single chokepoint
every PulseOS-initiated action must pass through. It is **design made
concrete**: a spec, plus the `ActionRequest` / `ActionResult` records and an
**allowlist-only registry** in code. **There is no executor in Phase 11** — the
executor is Phase 12 (`24-phase-12-safe-execution-prototype.md`).

- **Builds on:** Phase 10 (`22-phase-10-approval-capture.md`) — the gateway
  consumes an approved `ApprovalIntent`; it never reads an inbound channel.
- **Approval of record:** the Codex CLI Phase 10–12 implementation review
  (`codex-review-phases-10-12-implementation.md`) — *"`ActionRequest` /
  `ActionResult` pure types — SAFE NOW. Allowlist-only action registry — SAFE
  NOW. No executor side effects in Phase 11 except pure validation tests."*
- **Status:** **Phase 11 COMPLETE — 2026-05-18.** Spec + types + registry +
  tests implemented and committed.
- **Date:** 2026-05-18.

## 1. The gateway concept

One gateway. Every action request — whatever its source — passes through it,
or it does not happen. The gateway is the one place where the allowlist, the
approval check, and the param guard all live, and the one place an action
lifecycle is recorded. A single chokepoint means **one place to review, one
place to audit, one place to refuse**.

```
ActionRequest ─▶ [ GATEWAY ] ─▶ ActionResult            (Phase 12 executor)
                     │
                     ├─ 1. allowlist gate   — isAllowedAction()
                     ├─ 2. shape + param guard — validateActionRequest()
                     ├─ 3. approval gate    — an approved ApprovalIntent
                     │                         whose requested_action matches
                     └─ 4. demo handler     — a pure no-op; produces detail
```

Phase 11 builds gates 1–2 and the registry; Phase 12 builds gates 3–4 and the
executor. **No request reaches a handler without clearing every gate.**

## 2. The records

Both are **separate local record types** — never `PulseEvent` (changing
`PulseEvent` is HIGH risk; Codex/GitNexus re-confirmed). The action lifecycle
lives in `.pulseos/action-results.jsonl`, **not** in the 15-type event schema.

### `ActionRequest`
`id`, `task_id`, `approval_id` (must reference an approved `ApprovalIntent`),
`action` (a name — never a command string), `params` (scalar-only), `requested_at`.

### `ActionResult`
`id`, `request_id`, `approval_id`, `action`, `status` (`completed` | `rejected`),
`detail`, `ran_at`.

`action` is typed `string` (not `ActionType`) on both records on purpose: an
**unknown action name must be representable** so the gateway can reject it with
a recorded `ActionResult`, rather than the type system hiding it.

## 3. The allowlist registry

`ACTION_REGISTRY` (`lib/pulse/actions.ts`) is a **fixed allowlist** of exactly
three no-op demo actions. There is **no arbitrary command runner** — an action
is a registry key, never a command string.

| Action | `sideEffect` | Semantics |
|--------|-------------|-----------|
| `emit_event` | `none` | Dry-run only: previews whether the params would form an emittable event and reports the verdict. **Appends nothing** — `pulse-emit` stays the only event-log writer. |
| `dry_run_notification_preview` | `none` | Renders the one-line notification summary the request describes. **Sends nothing** — no channel, no OpenClaw, no network. |
| `record_mock_decision` | `none` | Describes a mock approval decision for a demo. **Writes nothing** to the approval ledger; cannot decide the approval that authorised it. |

Every entry declares `sideEffect: "none"` — the type permits no other value.
`isAllowedAction(name)` is the allowlist gate: an action absent from the
registry is rejected **before** validation or execution.

## 4. The param guard

`validateActionRequest` enforces: only the 6 `ActionRequest` keys; `params`
values are **scalar-only**; and `params` keys reject the imperative/authority/
secret set (`command`, `shell`, `exec`, `spawn`, `token`, `secret`, …) — the
same `FORBIDDEN_*` discipline as events and approvals. An action request
*describes intent*; it never carries a command or a credential.

## 5. Open decisions — answered for the bounded prototype

The Phase 11 design questions from `21-phase-10-12-boundaries.md`, answered at
the scope of this bounded, Codex-approved prototype:

| Question | Answer for the prototype |
|----------|--------------------------|
| **Scope tokens** | The unit of permission is an approved `ApprovalIntent`. A request is bound to one via `approval_id`; the gateway requires `status === "approved"` and `requested_action === action`. |
| **Operator identity** | `ApprovalIntent.decided_by` records who approved. The prototype captures it; it does not yet *prove* identity — a real identity mechanism stays Parth-gated. |
| **Audit log** | Every gateway run — completed *or* rejected — is recorded as an `ActionResult` in append-only `.pulseos/action-results.jsonl`. |
| **Kill switch** | Not built. For the prototype, the kill switch *is* the human: the gateway runs only from the manual `pulse-action` CLI; not running it is the off state. A runtime kill switch stays Parth-gated. |
| **Dry-run / rollback** | All three demo actions are no-ops — they are inherently dry-run and need no rollback. A non-no-op action class would need both, and stays Parth-gated. |
| **First allowed action class** | The three no-op demo actions. Nothing else. Any fourth action is a separate, Parth-gated, Codex-reviewed decision. |
| **Human-gating** | The approval is captured by a human via `pulse-approval` (Phase 10); the gateway is invoked by a human via `pulse-action` (Phase 12). No path runs an action without a human at both ends. |

## 6. Forbidden in Phase 11 (and the gateway, always)

No executor in Phase 11. No arbitrary command runner — ever. No shell, no
`exec`/`spawn`, no PTY. No network send. No git write/push. No filesystem write
outside the `.pulseos/` logs. No browser automation. No public route. No
dashboard button that runs an action. No daemon, watcher, scheduler, or
autonomous loop. No `PulseEvent` schema change.

## 7. Tests

`actions.test.ts` proves: the registry holds exactly the 3 allowlisted types;
every entry is `sideEffect: "none"`; the registry exposes no shell/network/git/
browser capability; `ACTION_TYPES` is disjoint from `PULSE_EVENT_TYPES` (the
event schema is untouched); `isAllowedAction` rejects every unknown action; and
`validateActionRequest` rejects forbidden param keys, non-scalar params, and
unknown fields.

## 8. STOP

Phase 11 is **design + schema + registry**. It runs nothing. Phase 12
(`24-phase-12-safe-execution-prototype.md`) builds the executor — strictly for
the three no-op demo actions, strictly behind an approved `ApprovalIntent`.
A real action gateway (non-no-op actions, runtime identity, runtime kill
switch, any action class beyond the three demo actions) stays **blocked** and
Parth-gated behind the AI-OS Phase-6 Action-Layer Safety Model.
