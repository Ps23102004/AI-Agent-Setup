# PulseOS Phases 10–12 — Approval Capture & Controlled-Action Boundaries

The **specification and boundary** document for PulseOS Phases 10, 11, and 12.
It is **docs-only**. Nothing in this document is implemented, and nothing here
authorises implementation — it specifies *what* each phase is, *where* its
hard edges are, and *which gate* must open before any of it is built.

- **Date:** 2026-05-18.
- **Approval of record:** the Codex CLI Phase 9–12 review
  (`codex-review-phases-9-12.md`) — *"Must Stay Docs-Only: Phase 10 approval-
  capture flow … Phase 11 controlled action-layer architecture … Phase 12
  execution semantics."*
- **Builds on:** Phase 9 (`20-phase-9-notification-only.md`) — PulseOS can
  *describe* a notification; it cannot send one, receive one, or act.
- **Status:** **SPEC ONLY.** Phases 10–12 are **not started**. Phase 10
  *capture*, Phase 11 design *finalization*, and Phase 12 implementation each
  need a fresh Parth decision **and** a fresh Codex review.

> ⚠️ These are **PulseOS build phases**. Phase 11 + Phase 12 together *are* the
> AI-OS roadmap's **"Phase 6 Action-Layer Safety Model"** — the dangerous
> action layer. They stay blocked behind Parth's Phase-6 sign-off.

---

## Phase 10 — Approval Capture

### 10.1 What it is

Phase 9 can describe an `approval-required` checkpoint as a notification. Phase
10 would let PulseOS **model and display an approval intent** — "a human was
asked to approve X; the decision is YES / NO / pending" — so the Observer can
show the approval queue of a run.

### 10.2 The bright line — display vs capture vs release

Three distinct things, with two hard gates between them:

| Stage | What it means | Gate |
|-------|---------------|------|
| **Display** | Render an approval *request* that already exists in the event log (`human.approval.required`) and its current derived state. | ✅ Safe — read-only derivation, the Phase 8 pattern. |
| **Capture** | Persist an operator's decision (YES / NO) into durable state — a new write path. | 🔶 **Parth approval + fresh Codex review.** |
| **Release** | An approved decision *causes* work to proceed — an event becomes a trigger. | 🔴 **Blocked** — this is the Phase 11/12 action layer. |

Phase 10 *display* is a natural extension of the existing read-only Observer.
Phase 10 *capture* is the first **write path** PulseOS would ever gain and is
therefore Parth-gated. **Release is never Phase 10** — an approval that
releases work is the action layer and is Phase 11/12.

### 10.3 The approval-intent model (spec — not implemented)

A future `ApprovalIntent` would be a **separate local record type** — the same
discipline Phase 9 used for `NotificationRecord`, and for the same reason
(changing `PulseEvent` is HIGH risk per the Codex GitNexus finding). Indicative
shape, for design discussion only:

| Field | Meaning |
|-------|---------|
| `id` | `appr:<sourceEventId>` — derived from the `human.approval.required` event. |
| `taskId` | the run the approval belongs to. |
| `sourceEventId` | provenance — the event that raised the request. |
| `ts` | when the request was raised. |
| `question` | the bounded summary of what is being approved. |
| `risk` | the risk the request carries (from the event payload). |
| `decision` | `pending` \| `approved` \| `declined` — **display-only** until capture is approved. |
| `decidedBy` / `decidedAt` | set **only** if/when capture is approved; absent otherwise. |

`decision` carries **no authority**. Even an `approved` `ApprovalIntent` does
**not** release work — it is a *record of a human's stated intent*, nothing
more. The boundary in `12-emission-protocol.md` still holds: a record may be
*displayed*; it may never *cause*.

### 10.4 What is docs-only now / what is Parth-gated

- **Docs-only now (this document):** the `ApprovalIntent` shape, the
  display-only derivation spec, the display-vs-capture-vs-release line.
- **Needs Parth approval + fresh Codex review:** any capture *write path* — a
  store for decisions, a `POST` route, a decision control in the UI.
- **Blocked (Phase 11/12):** any path where an approval releases work.

### 10.5 Forbidden in Phase 10

No `POST`/`PUT`/`DELETE` route; no decision store; no approval *button* that
writes; no path from a decision to an action; no inbound channel feeding a
decision (a phone reply that sets a decision is **release-adjacent** and is
Phase 11/12, not Phase 10).

---

## Phase 11 — Controlled Action Layer Design

### 11.1 What it is

The **design and specification** of the Action Gateway — the single chokepoint
every PulseOS-initiated action would pass through, if PulseOS is ever allowed
to act. Phase 11 is **design only**: it produces a spec and an answered
open-decision list. **No gateway code is written in Phase 11.**

### 11.2 The Action Gateway — concept

One gateway. Every action request — no matter the source — passes through it,
or it does not happen. The gateway is where scope, identity, audit, dry-run,
rollback, and the kill switch all live. The point of a single chokepoint is
that there is exactly one place to review, one place to audit, and one place to
kill.

### 11.3 Open decisions Phase 11 must answer

Phase 11's deliverable is a spec that answers, at minimum:

1. **Scope tokens.** What is the unit of permission? How is an action request
   bound to a scope? How are scopes granted, narrowed, and revoked?
2. **Operator identity.** Who is the actor? How is "Parth approved this"
   established and proven, not assumed?
3. **Audit log.** What is recorded for every request (allowed *or* denied)?
   Where does it live? What is the retention policy? Is it append-only and
   tamper-evident?
4. **Kill switch.** What does it disable, how fast, and what is the state of
   in-flight work when it fires? Who can trigger it, and how?
5. **Dry-run + rollback.** Every action class must be dry-runnable and have a
   defined rollback. What does "reversible" mean per class?
6. **The first allowed action class.** The smallest, safest, fully-reversible
   thing PulseOS could ever do — the *only* candidate for Phase 12. (See §12.)
7. **Human-gating.** Exactly where the human-in-the-loop approval sits in the
   request → gate → execute path, and why it cannot be bypassed.

### 11.4 What is docs-only / what is gated

- **Docs-only now:** nothing — Phase 11 has **not started**. Opening Phase 11
  design needs a **fresh Parth decision** and a **fresh Codex review**.
- **Blocked:** any gateway *code* — scopes, audit log, kill switch as runtime
  artefacts. Phase 11 is a spec; Phase 12 builds.

### 11.5 Forbidden in Phase 11

No gateway implementation; no scope-token code; no audit-log runtime; no kill-
switch runtime; no action route; no executor of any kind. Phase 11 is words.

---

## Phase 12 — Safe Action Execution Prototype

### 12.1 What it is

A prototype of **exactly one** narrow action class, executed **behind the
Phase 11 Action Gateway**. It is the first time PulseOS would *do* anything.
It is **blocked** until Phase 11 is signed by Parth *and* re-reviewed by Codex.

### 12.2 Required properties of the one action class

The Phase 12 prototype action class must be **all** of:

- **Non-destructive** — it cannot delete, overwrite, or corrupt anything.
- **Allowlisted** — one specific, named operation; never an arbitrary command.
- **Dry-runnable** — it can be previewed with zero effect, every time.
- **Reversible** — it has a defined, tested rollback.
- **Audited** — every invocation (and every refusal) is logged via the
  Phase 11 audit log.
- **Human-gated** — it executes only after an explicit, identity-proven
  human approval through the gateway, per request.
- **Scoped** — bound to a Phase 11 scope token; nothing runs outside its scope.

### 12.3 Hard prohibitions (absolute — never, in any phase)

- **No arbitrary shell.** Phase 12 **cannot execute arbitrary shell commands.**
  No `exec`, no `spawn` of a user-supplied command, no PTY.
- **No destructive file / git operations** — no `rm -rf`, no `git reset
  --hard`, no force-push, no table drops.
- **No autonomous loops, schedulers, daemons, or watchers.**
- **No public exposure** of any service.
- **No push to GitHub** as an action.
- **No action button that runs a command without a per-request human gate.**
- **No reply-to-execute** — an inbound phone reply may never trigger execution.

### 12.4 Gate

Phase 12 is **blocked**. It may not start until **all** hold:

1. Phase 11 design is **complete and signed by Parth**.
2. A **fresh Codex review** has approved the Phase 12 implementation plan.
3. The single action class meets every property in §12.2.

---

## Cross-phase requirements

### Needs Parth approval

Opening Phase 10 *capture*; opening Phase 11 *design*; opening Phase 12
*implementation*; any write path, route, action button, or executor; any
inbound command channel; any `PulseEvent` schema change; any push.

### Needs a fresh Codex review

Before Phase 10 capture; before Phase 11 design finalization; before Phase 12
implementation; before any edit GitNexus flags **HIGH** or **CRITICAL**. The
Phase 9–12 roadmap review (`codex-review-phases-9-12.md`) covers the **Phase 9
readiness layer only** — it is *not* a standing approval for 10–12.

### Test requirements (when a phase is eventually built)

Each phase, when approved and built, follows the established discipline: pure
derivation + focused Vitest coverage, `npm test` + `npm run build` green,
GitNexus impact before editing any symbol, `detect_changes` before each commit,
one slice per commit. A capture/gateway/executor additionally needs negative
tests proving the forbidden paths are *unreachable*, not merely unused.

### Obsidian logging

Manual only — PulseOS never writes the vault. After any approved phase, the
operator applies one memory update (date, phase, files, gates, GitNexus impact,
tests, decisions, next stop point) and emits a retrospective `memory.updated`
event with `pulse-emit`.

---

## Stop line

PulseOS today: a read-only / advisory observatory that can **describe** a
notification (Phase 9) but cannot send one, capture an approval, or act.

Phases 10, 11, and 12 are **specified here and stop here.** Each is a separate,
explicit decision for Parth, gated by a fresh Codex review. Nothing in this
document is, or authorises, an implementation. The action layer stays closed
until Parth opens it.
