# PulseOS — Phases 9–12 Connected Roadmap

Phases 9–12 are **one progression**, not four unrelated phases. They move
PulseOS from a pure read-only *observatory* toward a *human-gated control
plane* — one carefully-gated step at a time. This doc plans all four together
so the gates between them are explicit and nothing leaks forward.

- **Date:** 2026-05-18
- **Author:** Claude (operator), from the real Codex CLI plan
  (`codex-review-phases-9-12.md`, `gpt-5.5`, session `019e3b6a-…738b9`).
- **Approval of record:** `codex-review-phases-9-12.md`.
- **Builds on:** Phases 1–8 (complete, 2026-05-18) — the read-only Observer.

> ⚠️ **Phase-numbering:** these are **PulseOS build phases**. The dangerous
> **action layer** (the AI-OS roadmap's "Phase 6 Action-Layer Safety Model")
> is **PulseOS Phase 11 (design) + Phase 12 (prototype)**. Don't conflate the
> two numbering schemes.

---

## 1. The progression in one picture

```
Phase 8  ─ read-only Observer ─────────────────────────  [COMPLETE]
   │      observe; never act
   ▼
Phase 9  ─ NOTIFICATION-ONLY ──────────────────────────  [THIS SESSION]
   │      PulseOS can describe a checkpoint as a notification
   │      summary. Outbound only. No inbound. No real send yet.
   ▼
Phase 10 ─ APPROVAL CAPTURE ───────────────────────────  [DOCS-ONLY]
   │      Model + display an approval *intent*. Capturing a
   │      decision into state is Parth-gated. Never releases work.
   ▼
Phase 11 ─ CONTROLLED ACTION LAYER (DESIGN) ───────────  [DOCS-ONLY]
   │      Spec the Action Gateway: scopes, identity, audit,
   │      kill switch, rollback, the first allowed action class.
   ▼
Phase 12 ─ SAFE ACTION EXECUTION PROTOTYPE ────────────  [BLOCKED]
          One narrow, non-destructive, dry-runnable action class
          behind the Phase 11 gateway. No arbitrary shell. Ever.
```

Each arrow is a **hard gate**. A later phase never starts because an earlier
phase shipped — it starts only when Parth opens that specific gate.

## 2. Why one connected roadmap

Each phase produces exactly the input the next phase needs — and nothing more:

| Phase | Produces | Which the next phase needs |
|-------|----------|----------------------------|
| 9 | a *notification* — "here is a checkpoint a human should see" | 10 turns a notification about an approval into a captured *intent* |
| 10 | an *approval intent record* — "a human was asked; here is the decision" | 11 designs the gateway that an approved intent would, one day, release |
| 11 | an *Action Gateway spec* — scopes, audit, kill switch | 12 prototypes exactly one action class inside that spec |
| 12 | one *audited, dry-runnable, non-destructive action* | the AI-OS Phase 6 action layer proper |

Planning them apart risks Phase 9 quietly growing an inbound path, or Phase 10
quietly releasing work. Planning them together makes every boundary a line on
this page.

## 3. The four phases

### Phase 9 — Phone Notification-Only  *(implementable now)*

PulseOS can **describe** a workflow checkpoint as a short notification summary.
It is **outbound-shaped, send-disabled**: the notifier is a mock/local adapter
that *returns or prints* the summary it would send and **cannot** transmit
anything. There is **no inbound path** — no reply parser, no command intake.

- **Safe now (Codex SAFE NOW):** notification-only design doc; a mock/local
  notifier adapter; a separate notification record type; a dry-run CLI; a
  read-only readiness panel; tests.
- **Not in Phase 9:** real iMessage/OpenClaw send, any network call, any
  inbound message handling, any secrets.
- **Build doc:** `20-phase-9-notification-only.md`.

### Phase 10 — Approval Capture  *(docs-only this session)*

Model an **approval intent** — "a human was asked to approve X; the decision
is YES / NO / pending" — and a display for it. *Capturing* a decision into
durable state, or any path where an approval *releases* work, is **Parth-gated
and needs a fresh Codex review**.

- **Docs-only now:** the approval-intent data shape, the display-only spec,
  the exact line between "captured intent" and "released work".
- **Build doc / spec:** `21-phase-10-12-boundaries.md` §Phase 10.

### Phase 11 — Controlled Action Layer Design  *(docs-only this session)*

The **design/spec** for the Action Gateway — the single chokepoint every
action would pass through. It must answer: scope tokens, operator identity,
audit-log retention, kill-switch semantics, rollback/dry-run requirements, and
**the first allowed action class** (the smallest, safest, fully-reversible
thing). No gateway code is written until Parth opens the action layer.

- **Docs-only now:** the gateway architecture and open-decision list.
- **Build doc / spec:** `21-phase-10-12-boundaries.md` §Phase 11.

### Phase 12 — Safe Action Execution Prototype  *(blocked)*

A prototype of **exactly one** narrow action class behind the Phase 11
gateway: non-destructive, dry-runnable, audited, reversible. **It cannot
execute arbitrary shell commands** — ever. Blocked until Phase 11 is signed by
Parth *and* re-reviewed by Codex.

- **Blocked:** no code this session. Boundary spec only.
- **Build doc / spec:** `21-phase-10-12-boundaries.md` §Phase 12.

## 4. Safe order

`9 → 10 → 11 → 12`, in that order, never skipping. Phase 9's safe slice ships
this session. Phases 10–12 stay docs/spec only until Parth opens each gate in
turn. **Phase 12 never starts before Phase 11 is signed.**

## 5. Exact safety gates

| Gate | Rule |
|------|------|
| **Phase 9** | Notification *summaries only*. No inbound commands, no reply parser, no live iMessage/OpenClaw send. Real send needs Parth approval. |
| **Phase 10** | May *model and display* approval intent. May **not** capture a decision into durable state, and may **not** execute or release work. |
| **Phase 11** | Design/spec only. Must define scopes, identity, audit, kill switch, rollback, allowed action classes before any build. |
| **Phase 12** | No arbitrary shell. No destructive git/file actions. No public exposure. No daemons/autonomous loops. One reversible action class only. |

## 6. What can be implemented now

Per Codex (`codex-review-phases-9-12.md`, "Smallest Safe Implementation Path"),
all of the following are **SAFE NOW** and are built this session as the Phase 9
*notification-only readiness layer*:

1. Phase 9 notification-only **design doc** (`20-phase-9-notification-only.md`).
2. A **mock/local notifier adapter** — returns/prints a bounded summary, no
   network, no OpenClaw, no secrets, cannot send.
3. A **notification record type** — a *separate* local shape, **not** a change
   to `PulseEvent` (see §8).
4. A **dry-run CLI** — prints the notification it *would* send; sends nothing.
5. A read-only **dashboard readiness panel** — no send/test button; reads the
   existing `/api/observer` payload.
6. **Tests** for every guard above.

## 7. What must remain docs-only

- **Phase 10** approval-capture write path — until Parth explicitly approves
  storing approval decisions.
- **Phase 11** controlled action-layer architecture — until Parth approves
  opening action-layer design.
- **Phase 12** action execution semantics — until a separate Codex review and
  Parth's Phase-6 / action-layer sign-off.

## 8. The `PulseEvent` blast-radius constraint

Codex ran GitNexus `impact` on `PulseEvent` during the review:

> Changing `PulseEvent` is **HIGH risk**: 19 direct importers, 23 impacted
> files. Prefer a separate notification record shape.

This is **binding**. Phase 9's notification model is a **new, separate local
record type** (`NotificationRecord`) in its own module — it does not touch
`PulseEvent`, `schema.ts`'s event union, the validator, or the emitter's event
contract. The existing retrospective `phone.report.sent` event is untouched and
still describes a *past* fact. Any future change to `PulseEvent` itself is a
distinct Parth-approved, HIGH-risk decision.

## 9. What needs Parth approval

- Real phone / iMessage / OpenClaw outbound send.
- Any approval-*capture* write path (Phase 10 beyond display).
- Any `POST` / `PUT` / `DELETE` route on the dashboard.
- Any action button or dashboard control that triggers a command.
- Any action-execution prototype (Phase 12).
- Any change to the `PulseEvent` schema.
- Pushing to GitHub.
- Exposing any local service publicly.

## 10. What needs a separate Codex review

A fresh Codex CLI review is required **before**:

- Phase 10 approval *capture* (any decision-storing write path).
- Phase 11 controlled-action-layer design *finalization*.
- Phase 12 implementation.
- Any edit GitNexus flags **HIGH** or **CRITICAL**.

This review (`codex-review-phases-9-12.md`) covers the **Phase 9 notification-
only readiness layer only**. It is not a standing approval for Phases 10–12
beyond their docs/spec.

## 11. Test requirements

For every Phase 9 code slice, from `tools/dashboard/pulseos/`:

```bash
npm test        # vitest run — keep the baseline green; add focused coverage
npm run build   # next build — expect clean
```

Focused Vitest coverage for: notifier summary formatting, dry-run behaviour
(prints, never sends), the forbidden-outbound guard, readiness derivation, and
notification-record validation. UI change → load `/observer` on `:4317`, no
console errors.

## 12. Obsidian logging requirements

Manual only — PulseOS never writes the vault. After the Phase 9 build, the
operator applies one memory update logging: date, phase, files changed, safety
gates, GitNexus impact, test/build results, decisions, and the next stop point.
Then a retrospective `memory.updated` event is emitted by hand with
`pulse-emit` — no private note content in the event payload.

## 13. Forbidden capabilities (binding, all phases)

No command receiving, no reply-to-execute, no arbitrary shell, no PTY, no
destructive file/git operations, no autonomous loops, no schedulers, no
daemons, no watchers, no public exposure, no GitHub push, no real phone send
without approval, and no dashboard buttons that run commands.

## 14. Smallest safe implementation path (this session)

1. Save the Codex review → `codex-review-phases-9-12.md`. ✅
2. Write this connected roadmap → `19-phases-9-12-roadmap.md`. ✅
3. Build the Phase 9 notification-only readiness layer (§6) — separate
   `NotificationRecord` type, mock notifier, dry-run CLI, read-only panel,
   tests, build doc `20-phase-9-notification-only.md`.
4. Write the Phase 10–12 boundary spec → `21-phase-10-12-boundaries.md`
   (docs-only; no executable action code).
5. `npm test` + `npm run build`; GitNexus `detect_changes` before each commit.
6. Three separate commits (docs / Phase 9 feat / Phase 10–12 spec). **No push.**
7. Update Obsidian; emit a retrospective `memory.updated` event.

## 15. Stop line

After the Phase 9 notification-only readiness layer and the Phase 10–12 boundary
spec, **STOP**. Phase 10 capture, Phase 11 design finalization, and Phase 12
prototyping each need a fresh Parth decision and a fresh Codex review. PulseOS
stays a read-only / advisory observatory that can *describe* a notification but
cannot *send* one, *capture* an approval, or *act*.
