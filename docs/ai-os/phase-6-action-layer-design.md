# Phase 6 — Action-Layer Safety Model · Design for Human Review

> **STATUS: DESIGN ONLY — NOT IMPLEMENTED.**
> This document is a design specification for **Parth to review**. Nothing in
> Phase 6 is built or wired. There are **no live action buttons**, **no task
> dispatch**, and **no execution path** anywhere in the repo. Phase 6 cannot be
> implemented until this design is reviewed, the open decisions (§13) are
> answered, and Parth explicitly approves.
>
> Authored by Claude Code from a Codex CLI design pass (`gpt-5.5`, high
> reasoning). Per the governance invariant, the agent that drafts the control
> plane does **not** self-certify it — this design requires independent human
> review and human ownership of the controls in §12.

## 0. How to use this document

Phase 6 defines the **control plane** every later phase (7–13) must pass
through before any action executes. Read §1–§12, then answer the **Open
Decisions** in §13 and record a verdict in §14. Implementation is a separate,
human-approved step that does not begin from this document alone.

## 1. Core invariant

No component may execute an action directly. Every action-capable operation
routes through a single **Action Gateway** whose decision is the conjunction:

```
allow  =  known requester identity
        ∧ tier authorized for the action class
        ∧ correct action classification
        ∧ valid scope token for the exact subject/resource/action
        ∧ required dry-run present
        ∧ verified rollback readiness
        ∧ matching, unexpired, unused human approval
        ∧ kill switch not engaged/degraded
        ∧ pre-execution audit event persisted
```

The default result is **deny**. Each factor is *necessary but not sufficient*.

## 2. Action-request lifecycle

```
propose → classify → dry-run → review → approve/reject → execute → verify → log
```

1. **propose** — a requester submits an *intended* action, never an executable command.
2. **classify** — the policy engine assigns the effective action class + risk.
3. **dry-run** — the system computes the expected effect without applying it (where the class mandates it).
4. **review** — the human sees the exact action, effect, blast radius, rollback, and risk.
5. **approve/reject** — the decision is bound to one canonical request hash.
6. **execute** — the Action Gateway re-validates *all* permission factors immediately before execution.
7. **verify** — the actual result is checked against the approved dry-run expectation.
8. **log** — every transition is audit-recorded with hash chaining.

Execution must not happen before approval. Approval must not happen without a dry-run where one is mandatory.

## 3. Approval service

An action request is a *proposed action*. Each request carries: `action_request_id`,
requesting subject identity, action class, target resource, exact parameters,
expected effect, dry-run result reference, rollback declaration, scope-token
reference (if any), canonical request hash, expiration timestamp.

Requests queue in a **pending** state. The reviewer sees **one action at a
time** with exact target, effect, blast radius, dry-run output, rollback method,
and risk level.

**Approval binding** — a decision is recorded/signed over: canonical request
hash · dry-run hash · target resource · requester identity · action class ·
expiry · a one-time execution nonce. Any parameter change, target change,
regenerated dry-run, expired timestamp, or reused nonce **invalidates** the
approval. An approval is single-use and is never general permission.

## 4. Audit log

Append-only and **tamper-evident**. Each event records: timestamp, actor,
service/component, action-request id, lifecycle transition, classification
result, policy decision, approval decision, scope-token id, kill-switch state
at decision time, dry-run hash, input hash, output hash, rollback hash/artifact
reference, and the **previous event hash**.

Hash chain: `event_hash = SHA256(previous_event_hash + canonical_event_payload)`.
Large or sensitive inputs/outputs are stored as content-addressed artifacts;
the event stores hashes and metadata, not raw secret-bearing payloads.

Retention (default, subject to §13): full events ≥ 18 months; hash-chain roots
indefinitely; destructive/external/autonomous records indefinitely. **Audit
write failure ⇒ action denied** — no action executes if its pre-execution audit
event cannot be persisted.

## 5. Scope tokens

Deny-by-default capability grants. A token defines: subject, action-class
ceiling, resource scope, command/path/API allowlist, rate limits, lifetime,
environment constraints, rollback requirement, issuer, revocation status, token
hash/signature.

- **Issuance** — tokens permitting mutation / shell / external-IO / destructive
  / autonomous behavior require **human approval**. Tier 1 (Codex) may
  review/recommend. Tier 2/3 may request but never self-issue.
- **Lifetime** — short by default; minutes for shell/external/destructive;
  bounded sessions for repo-write; **no indefinite action tokens**.
- **Validation** — at the Action Gateway, immediately before execution, against
  the exact request. A token never replaces per-action human approval where the
  matrix requires it.
- **Revocation** — immediate via a revocation registry; a failed revocation
  check fails closed.

## 6. Dry-run mode

A dry-run computes and presents an action's expected effect **without applying
it**: exact target, proposed mutation/external effect, diff/command-preview/API
payload/summary, predicted blast radius, rollback method, confidence, known
uncertainty.

**Mandatory** for: `repo-write`, `shell`, `external-io`, `destructive`,
`autonomous`. `read-only`/`advisory` need classification + audit but no
dry-run. An action that cannot produce a meaningful dry-run is **blocked**
unless Parth approves a named exception for that exact action.

## 7. Kill switch

States: `armed` (can stop work) · `engaged` (no action-capable work starts;
queued work suspends; running work gets halt/cancel) · `degraded` (state
unverifiable ⇒ behave as engaged).

Parth is the ultimate controller; Tier 1 may *recommend* engagement; **no agent
may disengage it** — disengagement is an explicit human action. While engaged:
queued actions suspend, unapproved actions stay blocked, cancellable actions
get stop, non-cancellable actions enter containment, new scope-token issuance
is blocked, approvals may be recorded but not executed. **If kill-switch state
cannot be read, action execution is denied.**

## 8. Rollback model

Every permitted action declares a rollback kind **before** approval:

| Class | Rollback |
|-------|----------|
| `read-only`, `advisory` | `none` (no effect) |
| `repo-write` | `git-revert` / inverse patch / snapshot restore |
| `shell` | inverse-op or restore-from-backup — else **blocked** |
| `external-io` | compensating action where possible; explicit irreversible warning otherwise |
| `destructive` | verified backup / restore point **required before execution** |
| `autonomous` | rollback per contained sub-action; no blanket rollback claim |

Rollback readiness is **verified before execution** for repo-write, shell,
external-io, destructive, autonomous. If rollback cannot be guaranteed, the UI
says so plainly and the action is treated as higher risk; an irreversible
destructive action requires explicit human approval *of the irreversible
condition itself*.

## 9. Action classifications

The existing seven classes hold: `read-only`, `advisory`, `repo-write`,
`shell`, `external-io`, `destructive`, `autonomous`. Classes are not mutually
exclusive — the **effective class is the highest-risk applicable class** (e.g.
`rm` = shell + destructive ⇒ effective `destructive`).

Risk levels: **low** (read-only, advisory) · **medium** (repo-write with clean
rollback) · **high** (shell, external-io) · **critical** (destructive,
autonomous). Classification is rules-first; a human may override **upward
only** — agents may never downgrade a classification.

## 10. Permissions policy engine

Allow requires **every** check in §1 to pass; any failure ⇒ **deny**. Human
approval, scope token, and tier authority are each *necessary but not
sufficient* — all factors must hold together. The engine is deny-by-default and
its policy matrix is human-reviewed (§12).

## 11. UI confirmation flow

PulseCore stays **observation-only** until this model exists and is
independently reviewed. The human confirmation surface is a **dedicated
approval console** (an isolated review surface) — *not* a layer of buttons on a
general dashboard.

For each action the UI shows: requester · action class + risk level · the exact
action · target resource · dry-run result · diff/external payload · blast
radius · rollback method · irreversible warnings · scope token · approval
expiration · audit-record preview.

Confirmation requires deliberate approval of **one exact action**. High/critical
actions require typed confirmation (or equivalent friction) that includes the
action target. Rejected actions are logged with a reason; approved actions are
single-use.

## 12. What must be human-reviewed vs human-built vs agent-drafted

**Human-reviewed (Parth signs off):** policy matrix · classification rules ·
approval-binding model · audit retention policy · rollback requirements ·
kill-switch semantics · the first allowed action set.

**Human-built / directly human-controlled:** the kill-switch authority path ·
production approval secret/key custody · final policy configuration · the
irreversible-action override process.

**Agent-drafted only (then human-reviewed):** schema drafts · UI copy drafts ·
policy examples · dry-run presentation formats · audit-event examples ·
threat/risk analysis.

**Agents must not self-certify the control plane.**

## 13. Open decisions for Parth

These must be answered before any Phase 6 implementation begins:

| # | Decision | Your answer |
|---|----------|-------------|
| 1 | Where does the approval console live — separate app, local-only page, CLI, or PulseCore-adjacent but isolated? | |
| 2 | What identity proves human approval — local OS user, passkey, GitHub identity, signed file, other? | |
| 3 | Minimum acceptable audit retention period? | |
| 4 | Audit log storage — local-only, repo-committed, encrypted, or externally anchored? | |
| 5 | Which exact action class is enabled **first** after Phase 6 review? | |
| 6 | May any external I/O be allowed before `repo-write` is proven safe? | |
| 7 | What confirmation friction is required for high/critical actions? | |
| 8 | Besides Parth, may anyone engage the kill switch? | |
| 9 | Are irreversible actions categorically banned, or allowed with an explicit exception process? | |
| 10 | What counts as sufficient rollback proof for `shell` and `external-io` actions? | |

## 14. First-enablement scope (proposed — for review)

When Phase 6/7 implementation is later approved, the **smallest safe** set:

- **Allowed first (read-only / inspection):** audit inspection, approval-request
  creation, approval-queue viewing, dry-run *generation* for repo-write,
  policy simulation, scope-token preview, kill-switch state viewing, explicit
  kill-switch engagement, audit-log viewing.
- **Blocked initially:** live repo writes, shell execution, external
  messaging/API writes, destructive operations, autonomous loops, scheduled
  actions, background task dispatch, reusable approvals, broad/persistent scope
  tokens, PulseCore action buttons.
- **First real executable class (later):** narrow `repo-write` with a dry-run
  diff, human approval, `git` rollback, and no shell.

## 15. Top design risks

Approval reuse / parameter drift after approval · agents downgrading
classification · scope tokens becoming broad standing permissions · dry-run
output differing from real execution · audit logs becoming mutable/incomplete ·
a kill switch that is advisory rather than enforced · rollback claims accepted
without verification · a UI that makes high-risk actions look routine ·
PulseCore becoming an action surface too early · autonomous behavior emerging
from chained "single" actions.

## 16. Review verdict

> Phase 6 implementation is **not authorized** by this document. To proceed,
> Parth records below:

- **Decision:** approve design / request changes / block — _____________
- **Open decisions §13 answered:** yes / no
- **Authorized first-enablement class:** _____________
- **Notes / required changes:** _____________

Until this section is completed by Parth, Phase 6 remains design-only and the
AI OS stays read-only / advisory.
