# PulseOS — Codex CLI Review: Phases 9–12

A real Codex CLI planning + review pass over PulseOS **Phases 9–12** — the
phone-notification → approval-capture → controlled-action-layer → safe-execution
progression — with Codex acting as Tier-1 planner / manager / reviewer.
**Not simulated.**

- **Command:** `codex -m gpt-5.5 -c model_reasoning_effort=high -c sandbox_mode="read-only" exec`
- **Codex:** `OpenAI Codex v0.130.0`, model `gpt-5.5`, reasoning effort high,
  read-only sandbox, approval `never`, exit 0.
- **Session id:** `019e3b6a-82de-7e70-b1bb-b748044738b9`
- **Date:** 2026-05-18
- **Prompt:** the Tier-1 planner prompt — plan Phases 9–12 safely (safe order;
  what is implementable now; what stays docs-only; exact safety gates; what
  needs Parth approval; what needs separate Codex review; test, Obsidian, and
  forbidden-capability requirements; smallest safe implementation path).
  Codex was additionally asked to classify six concrete Phase-9 build items as
  **SAFE NOW / DOCS-ONLY / NEEDS PARTH APPROVAL**.

## ⚠️ Phase-numbering disambiguation — read this first

These are the **PulseOS build phases** numbered sequentially: Phases 1–8 are
complete, Phases 9–12 are this plan. Codex's earlier
`codex-review-remaining-roadmap.md` numbered a *safe read-only* slice "Phase 6:
Protocol Hardening" — that is **not** the action layer. The dangerous
**action layer** (the AI-OS roadmap's "Phase 6 Action-Layer Safety Model") is
**PulseOS Phase 11 (control-plane design) + Phase 12 (implementation)**. This
review keeps Phase 11/12 design/spec-only and blocked behind Parth sign-off.

## How this review is used

This Codex plan is the **approval of record** for the PulseOS Phase 9–12
roadmap and for the Phase 9 *notification-only readiness layer* implemented in
this session. It is **not** an approval for: real outbound phone/iMessage send,
approval *capture*, any action execution, any `PulseEvent` schema change, or any
push. Codex requires a **fresh, separate review** before Phase 10 capture,
before Phase 11 design finalization, and before Phase 12 implementation.

The connected roadmap derived from this review is
`19-phases-9-12-roadmap.md`; the Phase 9 build is `20-phase-9-notification-only.md`;
the Phase 10–12 boundary spec is `21-phase-10-12-boundaries.md`.

## GitNexus impact finding (Codex, verbatim)

Codex ran GitNexus `impact` on the shared `PulseEvent` type during the review:

> Changing `PulseEvent` is **HIGH risk**: 19 direct importers, 23 impacted
> files. Do not expand the existing event model unless Parth approves that
> specific blast radius. Prefer a separate notification record shape.

This is binding on the Phase 9 build: the notification model is a **separate
local record type**, not a change to `PulseEvent`.

---

## Codex output (verbatim)

**Verdict**
Plan only is approved. Small implementation for Phase 9 is safe only if it stays local, mock, read-only/display-oriented, and notification-only. Real outbound phone/iMessage, approval capture, and action execution remain gated.

GitNexus note: changing `PulseEvent` is **HIGH risk**: 19 direct importers, 23 impacted files. Do not expand the existing event model unless Parth approves that specific blast radius. Prefer a separate notification record shape.

**Safe Order**
1. **Phase 9:** notification-only design, mock/local notifier, dry-run CLI, read-only readiness panel.
2. **Phase 10:** approval intent model and display spec only; capture requires Parth approval.
3. **Phase 11:** controlled action layer design/spec only.
4. **Phase 12:** safe action prototype only after Phase 11 sign-off; no arbitrary shell, no destructive file/git operations.

**Smallest Safe Implementation Path**
| Item | Status | Notes |
|---|---:|---|
| Phase 9 notification-only design doc | **SAFE NOW** | Docs only. Must state no receive-command path. |
| Mock/local notifier adapter | **SAFE NOW** | No network, no OpenClaw/iMessage, no env secrets, no outbound send. |
| Notification event schema | **SAFE NOW** only as separate record shape | Do **not** modify `PulseEvent` unless Parth approves HIGH-risk schema blast radius. Existing `phone.report.sent` can remain retrospective event. |
| CLI dry-run notification command | **SAFE NOW** | Prints “would send”; sends nothing; no subprocess/network. |
| Dashboard notification status/readiness panel | **SAFE NOW** | Read-only; no send/test button; use existing `/api/observer` if possible. |
| Tests for the above | **SAFE NOW** | Required before commit. |

**Must Stay Docs-Only**
Phase 10 approval capture flow until Parth explicitly approves storing approval decisions.
Phase 11 controlled action layer architecture until Parth approves opening action-layer design.
Phase 12 execution semantics until separate Codex review and Parth Phase-6/action-layer sign-off.

**Exact Safety Gates**
Phase 9 gate: notification summaries only; no inbound commands; no reply parser; no live iMessage/OpenClaw send without Parth approval.
Phase 10 gate: may model/display approval intent; may not execute or release work.
Phase 11 gate: design/spec only; must define scopes, identity, audit, kill switch, rollback, allowed action classes.
Phase 12 gate: no arbitrary shell; no destructive git/file actions; no public exposure; no daemons/autonomous loops.

**Needs Parth Approval**
Real phone/iMessage send, any approval capture write path, any POST/PUT/DELETE route, any OpenClaw outbound integration, any action button, any action execution prototype, any schema change to `PulseEvent`, any push to GitHub.

**Needs Separate Codex Review**
Before Phase 10 capture, before Phase 11 design finalization, before Phase 12 implementation, and before any HIGH/CRITICAL GitNexus impact edit.

**Test Requirements**
Run from `tools/dashboard/pulseos`:

```bash
npm test
npm run build
```

Add focused Vitest coverage for notifier formatting, dry-run behavior, forbidden outbound behavior, readiness derivation, and schema/record validation. If UI changes, verify `/observer` locally with no console errors.

**Obsidian Logging**
Manual only. Log date, phase, files changed, safety gates, GitNexus impact, tests/build results, decisions, and next stop point. Do not auto-write the vault. Emit only a retrospective `memory.updated` event after the operator-applied log.

**Forbidden Capabilities**
No command receiving, reply-to-execute, arbitrary shell, PTY, destructive file/git operations, autonomous loops, schedulers, daemons, watchers, public exposure, GitHub push, real phone send without approval, or dashboard buttons that run commands.

**Claude Implementation Plan**
1. Refresh GitNexus, inspect current tree, and run impact before editing any symbol.
2. Add `docs/ai-os/pulseos/19-phase-9-notification-only.md`.
3. Implement a separate local notification record type, not `PulseEvent`.
4. Add a mock notifier adapter that returns/prints a bounded summary and cannot send.
5. Add a dry-run CLI that prints the notification payload only.
6. Add a read-only Observer readiness panel if impact is LOW/MEDIUM.
7. Add tests for every guard above.
8. Run `npm test`, `npm run build`, GitNexus `detect_changes`.
9. Stop before real outbound notification or approval capture.

---

## Operator note on doc numbering

Codex's implementation plan step 2 named `19-phase-9-notification-only.md`. The
operator placed the Phase 9 build doc at `20-phase-9-notification-only.md` so
that `19-phases-9-12-roadmap.md` (the connected roadmap this review asked for
first) keeps the lower number. Content and intent are unchanged; only the
filename differs from Codex's step-2 string.
