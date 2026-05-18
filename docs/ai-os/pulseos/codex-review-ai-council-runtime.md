# Codex Review — PulseOS AI Council Runtime (Phases 13–14)

> **Reviewer:** Codex CLI (`codex exec`, `model_reasoning_effort=high`, `--sandbox read-only`)
> **Date:** 2026-05-18
> **Scope:** Phase 13 notification-only transport + Phase 14 AI Council runtime prototype
> **Verdict:** approve-with-conditions (both phases) — record-and-display only.
>
> This is the verbatim Codex CLI review of record. It is the approval gate for
> Phases 13–14. The build that follows enforces every condition below
> structurally (separate schemas, dry-run-only transport, no executor path).

---

# PulseOS Architecture Review

## 1. Verdict

### Phase 13: Phone Notification-Only Transport

**Verdict: approve-with-conditions.**

Approved only as a **dry-run notification visibility layer**. It may model phone delivery readiness, render notification status, and record intended notifications. It must not send real phone messages, parse inbound replies, monitor Messages.app, or run OpenClaw actions.

The stale global OpenClaw build and unconfirmed Messages.app Full Disk Access mean real delivery is out of scope.

### Phase 14: AI Council Runtime Prototype

**Verdict: approve-with-conditions.**

Approved only as a **record-and-display prototype**. It may define `CouncilRun` records, council-specific event types, dashboard timelines, routing metadata, local-model feedback records, and Obsidian log templates.

It must not call models, route work, execute responses, spawn agents, run shells, or transform council output into actions.

---

## 2. Architectural Risks And Required Neutralization

### Risk: Phone transport becomes remote control

Neutralize by making Phase 13 strictly outbound-intent visibility only.

Required:

- No inbound message reader.
- No reply parser.
- No phone-command grammar.
- No webhook listener.
- No daemon, watcher, scheduler, polling loop, or background process.
- No API that accepts phone-originated instructions.

The phone rail may show readiness and dry-run notification records only.

### Risk: Dry-run accidentally becomes real send

Neutralize structurally.

Required:

- `dryRun: true` must be the only valid execution mode.
- Any non-dry-run branch must be absent, not disabled by config.
- OpenClaw readiness detection may inspect availability/version only.
- No OpenClaw send/invoke path should exist in Phase 13.
- Tests must assert that real-send mode cannot be constructed.

### Risk: Council prototype becomes an executor

Neutralize by separating council records from execution systems.

Required:

- `CouncilRun` and council events must be append-only observability records.
- Council output must not feed the Phase 11-12 action gateway.
- No model SDK clients.
- No shell, PTY, process spawn, agent spawn, or CLI execution from council code.
- No autonomous retry loop.
- No automatic task routing.

### Risk: Council events contaminate PulseEvent schema

Neutralize with a separate event namespace and storage path.

Required:

- The existing 15-type `PulseEvent` schema must remain unchanged.
- The 6 council event types must live in a separate schema.
- Dashboard readers must treat Pulse events and Council events as distinct sources.
- Tests must fail if council event types are accepted as `PulseEvent`.

### Risk: Model output is trusted too early

Neutralize with explicit review-state modeling.

Required:

- Any model response record must remain advisory until reviewed by Claude and Codex.
- Council finalization must require review metadata.
- Local-model feedback must never directly alter routing, actions, approvals, or execution state.
- “Retry recommendation” is a note, not an instruction.

---

## 3. Required Safety Gates / Boundaries

The code must enforce these structurally:

- Dashboard remains read-only: no writes, no execution, no mutations.
- Writers remain manual operator CLIs only.
- All writes stay path-bounded to the git-ignored `.pulseos/` directory.
- No public network listener.
- No GitHub push.
- No arbitrary shell execution.
- No background loops, daemons, watchers, schedulers, or timers.
- No inbound phone handling.
- No model invocation.
- No automatic use of model output.
- No destructive action type.
- ApprovalIntent remains required before any existing allowlist action gateway path.
- Council records must not be convertible into ApprovalIntent automatically.
- Notification transport must expose dry-run records, not delivery side effects.

---

## 4. Routing Matrix And Review-Gate Ordering

The routing matrix is sound as an **advisory visibility taxonomy**:

- Coding: `Qwen -> Claude -> Codex`
- Debugging: `DeepSeek -> Claude -> Codex`
- Research: `Gemini/Grok/ChatGPT -> Claude/Codex`
- Planning: `ChatGPT/Codex -> Claude`
- Summarization: `Gemma -> Claude`
- Repo: `GitNexus -> Claude -> Codex`

The important property is that weaker, narrower, or local models appear early, while stronger review agents appear later.

Required interpretation:

- The matrix describes expected review order, not executable routing.
- `Claude + Codex` review is the trust boundary for anything that could influence implementation.
- GitNexus may inform repo understanding, but must not authorize edits or actions by itself.
- Gemma is planned only because it is not installed locally.
- ChatGPT/Gemini/Grok are planned only because required API keys are absent.

The matrix must be stored as declarative metadata, not executable dispatch logic.

---

## 5. Local-LLM Feedback Loop Design

The feedback loop should record what a local or weaker model got wrong without creating automation pressure.

Recommended fields:

- `runId`
- `model`
- `taskType`
- `promptSummary`
- `responseSummary`
- `reviewer`
- `reviewStatus`
- `wrong`
- `missingContext`
- `hallucination`
- `weakPattern`
- `retryRecommended`
- `reviewNotes`
- `createdAt`

The record should answer:

- What did the model misunderstand?
- What context was missing?
- Did it invent facts, files, APIs, or capabilities?
- Was the reasoning pattern weak or incomplete?
- Would a retry be useful, and with what added context?

Safety rule:

`retryRecommended` must be advisory text only. It must not trigger another model call, queue work, create an ApprovalIntent, invoke a CLI, or update routing automatically.

---

## 6. Test Requirements

Phase 13 tests must cover:

- Transport defaults to dry-run.
- Real-send mode cannot be constructed.
- OpenClaw readiness detection handles absent, stale, and present CLI states.
- Stale `2026.2.3-1` global OpenClaw is reported as non-canonical or warning state.
- No inbound/reply parser exports exist.
- All 8 message templates render deterministic output.
- Notification status panel reads records only.
- Dashboard performs no writes.

Phase 14 tests must cover:

- `CouncilRun` schema validation.
- The 11 council rails are accepted only in council records.
- The 6 council event types remain separate from the 15 PulseEvent types.
- PulseEvent schema rejects council event types.
- Routing matrix is declarative and does not dispatch execution.
- Council timeline is read-only.
- Local-LLM feedback records validate all error categories.
- Council finalization requires review metadata.
- Council output cannot create ApprovalIntent or action gateway calls.
- No model SDK, shell, PTY, spawn, scheduler, watcher, or network listener path is reachable.

Regression tests must preserve:

- Existing 154 passing tests.
- Clean build.
- Existing Phase 9 notification-only behavior.
- Existing Phase 10 approval capture behavior.
- Existing Phase 11-12 allowlist-only no-op action gateway behavior.

---

## 7. STOP LINE

A fresh architecture review plus explicit human approval is required before any of the following:

- Real phone notification delivery.
- OpenClaw command execution.
- Messages.app access.
- Inbound phone reads or reply parsing.
- Any model API call.
- Any local Ollama invocation from PulseOS.
- Any autonomous routing.
- Any retry loop, daemon, watcher, scheduler, or background worker.
- Any shell, PTY, process spawn, or arbitrary command execution.
- Any conversion from council output to ApprovalIntent.
- Any new action beyond the existing approved no-op demo actions.
- Any change to the 15-type PulseEvent schema.
- Any public network exposure.
- Any GitHub push or destructive action.

Until then, Phases 13 and 14 are acceptable only as **append-only observability, dry-run notification visibility, and council record display**.
