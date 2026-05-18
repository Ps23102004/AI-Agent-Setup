# PulseOS Phase 8 — Research / Local-LLM Advisory Visibility

Phase 8 makes the **`research`** and **`local-llm`** rails visible in the
Observer — as *advisory* output. It is the last of the Codex-approved safe
read-only phases (4–8).

- **Builds on:** Phase 1 (the rails + event feed) + Phase 3 (`pulse-emit`).
- **Approval of record:** the Codex CLI remaining-roadmap review
  (`codex-review-remaining-roadmap.md`) — *"PulseOS may display `research` and
  `local-llm` rail events if manually emitted. PulseOS must not call
  Gemini/Grok/Ollama as part of this phase."*
- **Status:** **Phase 8 COMPLETE — 2026-05-18.** Slices 1–3 implemented,
  tested, committed.
- **Date:** 2026-05-18.

## 1. The gap

The `research` (ChatGPT/Gemini/Grok) and `local-llm` (Ollama) rails exist in
the schema but were *deferred* — no events, no dedicated view. Their output has
a specific hazard the rail map calls out: research must never "present
unverified claims as fact"; local-LLM must never "approve production changes".
A research finding or a local-model draft shown plainly in the feed could be
mistaken for a verified fact or an approval.

## 2. The advisory model

`ADVISORY_RAILS = ["research", "local-llm"]` (`schema.ts`) names the two rails
whose events are **advisory only** — never a verified fact, never an approval,
never authority to act.

`deriveAdvisoryEvents(events)` (`derive.ts`) is pure — it filters the event log
to the advisory rails, newest-first. `isAdvisoryRail(rail)` is the predicate.

## 3. The advisory-feed panel

`components/observer/advisory-feed.tsx` renders below the memory-links panel.
Every row is tagged **`advisory`** and shows the rail (research / local-llm),
event type, and summary. A standing banner states the contract: *advisory only
— not a verified fact, not an approval, never authority to act; PulseOS
displays these when the operator manually emits them and never calls a research
provider or a local model.*

`Observer` computes `deriveAdvisoryEvents(events)` internally; its prop
signature is unchanged, so `ObserverPage` is unaffected (GitNexus impact: LOW).

## 4. Display only — no provider calls

This phase adds **visibility, not capability**. PulseOS does not call ChatGPT,
Gemini, Grok, or Ollama. An advisory event reaches the panel exactly one way:
the operator runs `pulse-emit` by hand (the same manual discipline as every
other event — `12-emission-protocol.md`). The advisory rails were verified with
two manually-emitted sample events (`agent.message` on `local-llm` and
`research`).

## 5. Safety invariants (binding — all hold)

1. `deriveAdvisoryEvents` / `isAdvisoryRail` are **pure** — no I/O, no provider
   calls, no execution.
2. **No provider call.** PulseOS never invokes a research provider or a local
   model — Phase 8 is display of manually-emitted events only.
3. **No new write path, no new route.** The panel reads the existing
   read-only `/api/observer` payload.
4. An advisory event is rendered **tagged `advisory`** — it can never be
   mistaken for a verified fact, an approval, or authority.
5. No daemon, watcher, scheduler, WebSocket, or autonomous loop is added.

## 6. Slices

1. **Derivation — DONE** (`adbca34`). `ADVISORY_RAILS` in `schema.ts`;
   `deriveAdvisoryEvents` + `isAdvisoryRail` in `derive.ts`; +4 vitest tests.
2. **Advisory-feed panel — DONE** (`49b9992`). `AdvisoryFeed` component wired
   into `Observer`; verified on `:4317` with two sample advisory events.
3. **Docs — DONE.** This document.

## 7. Tests / build

`npm test` — 82 passing (was 78; +4 for `deriveAdvisoryEvents` /
`isAdvisoryRail`). `npm run build` clean. GitNexus `detect_changes` before each
commit: LOW–MEDIUM (MEDIUM only because `Observer` participates in its own
render flow; no signature change).

## 8. STOP — Phase 8 is the last safe phase

Phases 4–8 (the Codex-approved read-only observability slices) are **complete**.
PulseOS stays a read-only / advisory observatory.

**The next phase is gated and not started.** Phase 9 (phone notification-only)
is external IO and needs a **fresh, separate Parth approval** plus a new Codex
review. Phase 10 approval *capture*, and Phases 11–12 (the action layer / the
AI-OS "Phase 6") stay **blocked**. Nothing here adds an action button, a
notification, a daemon, a watcher, a scheduler, or an autonomous loop — and
nothing should until Parth opens that gate.
