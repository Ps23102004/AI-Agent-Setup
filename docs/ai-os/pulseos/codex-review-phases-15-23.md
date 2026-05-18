# Codex Review — PulseOS Phases 15–23

A **real Codex CLI** architecture review of the PulseOS Phases 15–23 plan, run
as the gate required by the Phase 14 STOP LINE before any live model call,
notification send, or controlled action is built.

- **Date:** 2026-05-18
- **Reviewer:** Codex CLI `codex-cli 0.130.0`, model `gpt-5.5`,
  `model_reasoning_effort=high`
- **Command:**
  ```
  codex -m gpt-5.5 -c model_reasoning_effort=high exec "Plan PulseOS phases
  15-23 safely with real Octogent integration, local/web model rails, phone
  notifications, approvals, controlled actions, neural UI, browser planning,
  memory intelligence, supervised workflow demo. No arbitrary shell, no
  destructive actions, no inbound phone control, no public exposure, no push."
  ```
- **Exit code:** 0
- **Verdict:** **APPROVED as a phased roadmap.** Not a block. Codex returned a
  constructive phase table with explicit safety boundaries, global gates, and a
  recommended build order. During the review Codex used the GitNexus MCP graph
  to ground the plan in the real repo.

---

## 1. Codex's verdict (verbatim)

> Planned as a **phase roadmap only**. No files changed, no shell actions
> beyond read-only inspection, no push.

### Codex phase table

| Phase | Scope | Safety Boundary | Exit Criteria |
|---|---|---|---|
| 15 | **Real Octogent Read-Only Integration** | Connect only to an already-running local Octogent API. No auto-start, no PTY spawn, no terminal write, no WebSocket command path. | PulseOS shows Octogent health, terminal/tentacle counts, stale/running states, and last update from real local status. |
| 16 | **Model Rail Runtime Rails** | Local/web model calls may only produce advisory `CouncilRun` records. No model output becomes an approval or action. Check current provider docs before API wiring. | Local Ollama and configured web providers can be probed/called through bounded adapters with timeout, budget, redaction, and review metadata. |
| 17 | **Outbound Phone Notifications** | Outbound-only. No inbound reads, no reply parser, no command grammar, no Messages control path. | OpenClaw/iMessage can send approved workflow checkpoint messages; every send has dry-run preview, approval record, and audit result. |
| 18 | **Approval Authority Hardening** | Approval capture still does not release work directly. No phone approval, no unsigned identity. | Approval records include operator identity proof, scope, expiry, risk, target, requested action, and tamper-evident audit linkage. |
| 19 | **Controlled Action Gateway v1** | No arbitrary shell, no destructive actions, no git push, no public exposure. Actions are allowlisted, reversible, dry-runnable, scoped, and audited. | First real non-destructive action class exists, likely local notification/memory bookkeeping, with kill switch and rollback notes. |
| 20 | **Neural UI / Supervision Console** | UI remains a commandless observatory unless a per-request gateway path is explicitly invoked outside the dashboard. No hidden action buttons. | PulseOS shows live rails, Octogent state, model deliberation, approvals, phone sends, action audit, and kill-switch state clearly. |
| 21 | **Browser Planning Layer** | Planning only by default. No browser action execution from PulseOS. Autobrowse remains human-gated, one-action max, no login/payment/settings surfaces. | PulseOS can display browser plans, risk classification, target URL, proposed single action, and manual approval status. |
| 22 | **Memory Intelligence Layer** | No automatic Obsidian writes. No private vault dump. Memory output is cited, advisory, and manually applied. | PulseOS can surface relevant repo memory, decisions, local-model feedback, and retrieval quality notes for a workflow. |
| 23 | **Supervised Workflow Demo** | Demo must be local-only, supervised, non-public, and stoppable. No push. No destructive operation. No inbound phone control. | One end-to-end demo: plan → GitNexus impact → model advice → Octogent visibility → approval → outbound notice → controlled no/low-effect action → audit → memory note. |

### Codex global gates

> Before implementation of any phase:
> 1. Fresh Codex review for the phase plan.
> 2. GitNexus impact before editing each function/class/method.
> 3. Warn and pause if GitNexus returns HIGH or CRITICAL risk.
> 4. Tests plus build for `tools/dashboard/pulseos`.
> 5. `gitnexus_detect_changes()` before any commit.
> 6. No push unless separately requested.

### Codex recommended order

> Build 15 first. It gives real Octogent value without execution risk. Then 16
> for advisory model rails, 17 for outbound-only notifications, and 18-19 only
> after the approval/audit model is strong enough to carry controlled actions.
> UI, browser planning, memory intelligence, and the supervised demo should
> come after the safety primitives are visible and testable.

---

## 2. Reconciliation with the operator's phase numbering

Codex re-ordered the phases around an "Octogent first" recommendation. The
operator's master prompt uses a fixed numbering. This build keeps the
**operator's numbering** (15 = real model invocation, 20 = neural UI + Octogent)
but **adopts every Codex safety boundary**, mapping them by topic, not by number:

| Operator phase | Codex boundary applied |
|---|---|
| 15 — Real model invocation | Bounded adapters: timeout, output budget, redaction, review metadata; output is advisory only. |
| 16 — AI Council runtime | Model output may only produce advisory `CouncilRun` records — never an approval or action. |
| 17 — Phone notifications | Outbound-only; dry-run preview + approval record + audit result; no inbound path. |
| 18 — Approval bridge | Identity, scope, expiry, risk, target, requested action, tamper-evident audit linkage; approval never releases work. |
| 19 — Controlled actions | Allowlist-only, reversible, dry-runnable, scoped, audited; kill switch + rollback notes; no arbitrary shell. |
| 20 — Neural UI + Octogent | Commandless observatory; no hidden action buttons; read an already-running local Octogent API only; show kill-switch state. |
| 21 — Browser layer | Planning/spec only; no browser action execution from PulseOS. |
| 22 — Memory intelligence | No automatic Obsidian writes; no vault dump; cited, advisory, manually applied. |
| 23 — Supervised demo | Local-only, supervised, non-public, stoppable; no push. |

---

## 3. Binding constraints carried into the build

Every constraint below is **enforced structurally** (by type or guard), not by
configuration:

1. **The PulseOS web app calls no model and runs no action.** Real I/O — Ollama
   calls, action runs — happens only in operator-invoked `scripts/*.mjs` CLIs.
   The Next.js dashboard remains a read-only observatory.
2. **Model output is advisory.** A model invocation produces an append-only
   record; it is never converted into an `ApprovalIntent` or an `ActionRequest`.
3. **Bounded adapters.** Every real model call has a timeout, an output cap, a
   small prompt budget, and secret redaction.
4. **Octogent is read-only.** PulseOS reads an already-running local Octogent
   HTTP API; it never starts Octogent, spawns a PTY, writes a terminal, or opens
   a command WebSocket.
5. **Allowlist-only actions.** Phase 19 actions are a fixed allowlist of safe,
   read-only / no-op operations with approval, audit log, and a kill switch.
   No arbitrary shell.
6. **Outbound-only phone.** No inbound channel, reply parser, or command
   grammar anywhere.
7. **No push, no public exposure, no destructive operations** at any phase.

---

## STOP LINE (carried forward)

This review authorises building Phases 15–23 **as scoped above**. It does **not**
authorise: a push, public exposure, an inbound phone channel, arbitrary shell
execution, autonomous loops, or converting model output into executable action.
Each of those remains a separate, explicitly-gated decision.
