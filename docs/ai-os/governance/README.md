# AI OS — Governance & Safety Specification (Phase 2B)

This directory is the **governance and safety contract** for the AI Operating
System. It is the mandatory specification that every later action-capable phase
(6 → 13) depends on.

> **Specification only.** Phase 2B defines the model. It does **not** enforce
> anything at runtime — no approval service, no audit writer, no kill switch is
> active. Runtime *enforcement* is Phase 11 (Governance Runtime) and is gated
> behind Phase 6 (Action-Layer Safety Model) and explicit human review.

## Documents

| File | Defines |
|------|---------|
| `authority-model.md` | The agent tier model — who reviews, approves, executes. |
| `approval-matrix.md` | Action classes × approval requirements; confirmation, dry-run, destructive-action rules. |
| `execution-scopes.md` | The scope-token model, trust boundaries, secrets policy. |
| `audit-and-rollback.md` | Audit logging, kill switch, rollback, failure escalation. |

## Schemas

`schemas/` holds JSON Schemas (draft 2020-12) for the core records — they are
contracts, not live code:

- `audit-event.schema.json` — one append-only audit-log entry.
- `approval-request.schema.json` — one action approval request.
- `scope-token.schema.json` — one capability scope grant.

## Templates & config

- `templates/decision-record.template.md` — governance decision record.
- `governance.config.stub.json` — a **deny-by-default** policy config stub;
  `enforced: false` — not a runtime config.

## Core principles

1. **Deny by default.** Every action class is denied until explicitly granted.
2. **Least privilege.** Scope tokens grant the narrowest capability that works.
3. **No self-promotion.** An agent cannot grant itself authority or approve its
   own action-capable work.
4. **Human gate.** Action-capable phases, external IO, and autonomy require
   explicit human approval — see `approval-matrix.md`.
5. **Everything audited.** Every action-capable operation produces an
   append-only audit event.
6. **Reversible by design.** Every action class declares a rollback path
   before it is permitted.
