# Audit, Kill Switch, Rollback & Failure Escalation

Specification only — none of these mechanisms is active in Phase 2B. They are
the contract that Phase 6 (Action-Layer Safety Model) and Phase 11 (Governance
Runtime) must implement.

## Audit log

- Every action-capable operation emits one **append-only** audit event.
  Schema: `schemas/audit-event.schema.json`.
- An audit event records: actor, actor tier, reviewer, approver, action class,
  tool, target, scope-token id, reason, input/output/diff **hashes** (never raw
  secret-bearing content), timestamp, result, kill-switch state.
- The log is append-only and tamper-evident before production (Phase 13).
- Read-only and advisory operations are logged at lower verbosity but still
  attributable.

## Kill switch

- A single control that **halts queued and running action-capable work** where
  technically possible.
- States: `armed` (normal), `engaged` (halt — no new actions start, running
  actions stop/abort where possible).
- The human (Parth) can always engage it. It is not autonomously re-armed.
- While `engaged`, every action request fails closed.

## Rollback model

- Every action class declares a **rollback path before it is permitted**. An
  action with no rollback path and irreversible effect is `destructive` and
  blocked without explicit human approval.
- Rollback kinds: `git-revert` (repo writes), `inverse-op` (a defined undo),
  `restore-from-backup` (data), `none` (irreversible — requires the strongest
  gate).
- Per-batch rollback for this campaign: each phase batch is one clean commit;
  if validation fails, the latest batch is reverted immediately and not carried
  forward.

## Failure escalation

| Failure | Response |
|---------|----------|
| Validation fails | Fail closed; revert the batch; do not proceed. |
| Action denied by policy | Fail closed; emit audit event; report to operator. |
| Repeated failure (≥ N retries) | Stop; escalate to Codex review, then human. |
| Unexpected / unsafe state | Engage kill switch; halt; escalate to human. |
| Scope or authority violation attempt | Block; audit; escalate to human immediately. |

## Campaign halt point

This governance spec authorizes Phases 2B–5 (read-only / advisory). The
campaign **halts before Phase 6**. Implementing or enabling the audit writer,
kill switch, approval service, or scope-token enforcement requires a separate,
human-approved phase — and must not be self-certified by the agent that built
it (see `authority-model.md`).
