# PulseOS Design — Codex CLI Architecture Review

A real Codex CLI review of the PulseOS architecture, per the AI OS rule that
Codex is the Tier-1 planner/reviewer. **Not simulated.**

- **Command:** `codex -m gpt-5.5 -c model_reasoning_effort=high exec "<prompt>"`
- **Codex:** `OpenAI Codex v0.130.0`, model `gpt-5.5`, reasoning effort high,
  sandbox `workspace-write`, approval `never`, exit 0.
- **Date:** 2026-05-17 · session `019e38fe-0f30-7631-921c-ad59b8a9d0dd`
- **Prompt:** the architecture summary + the 6 review questions from
  `01-architecture.md` §H.

## Verdict — **MODIFY**

Codex approved the architecture *in intent* — "safe as scoped, but the scope
must be narrowed and enforced structurally" — and required 5 changes.

### Required changes

1. **Reduce Phase 1** to: local Hub state, append-only event log, schema
   validation, read-only Canvas, event feed, transcript display, static
   strands, tool audit, and phone mock only.
2. **Defer** real Phone, Research, Local LLM, Claude execution, validation
   execution, Obsidian mutation, live collectors, PTY, and one-click strands.
3. **Single host dashboard** — make PulseOS the host and reuse/embed PulseCore;
   do not create a third dashboard.
4. **Explicit "no action surface" rules** in the UI spec: no shell, no live
   PTY, no run buttons, no agent spawning, no workflow execution.
5. **Schema-first** implementation with fixture data before any collector or
   integration work.

### Key answers (condensed)

- **Safe?** Yes, but only as a read-only observer; the named future rails
  (phone, execution, one-click strands, PTY) must be **disabled future-state
  concepts, not partially wired capabilities**.
- **Too broad?** Yes for Phase 1. Defer the Phone, Research, and Local LLM
  rails; model Claude/Codex/Validation as *observed external actors*, not
  things PulseOS invokes.
- **Smallest prototype:** one PulseOS page rendering a graph from
  `hub-state.json` + a feed from `events.jsonl` + a task/session detail panel
  + a strand checklist + a "read-only / Phase 1" safety rail; a tiny schema
  module (types + validation + graph derivation); seed data for one realistic
  Helix-style task. No real integrations, no phone, no collectors.
- **Incremental without chaos:** pick one host (PulseOS :4317), schema first,
  fixture data only, one vertical slice, visible phase/capability badges, **no
  new runtime services** (no daemon/broker/queue/db/socket/cron/agent-runner),
  keep PulseCore subordinate as a graph component, test the schema + graph
  derivation.
- **Must stay blocked:** shell exec, live PTY, one-click strands, autonomous/
  scheduled runs, cron, agent spawning, Claude/Codex invocation from the UI,
  git/file writes, install, test/Docker/GitHub execution from the UI, real
  approve-by-text that triggers anything, hidden collector side effects, and
  any event consumer that auto-triggers another action.

## How the design incorporates the review

| Codex change | Applied in |
|--------------|-----------|
| 1 — narrow Phase 1 | `09-phase-1-observer.md` — P1 is fixture-only, the exact 10-item list |
| 2 — defer rails/collectors | `01-architecture.md` §4 phasing; `04-agent-rails.md` per-rail phase column |
| 3 — single host, embed PulseCore | `01-architecture.md` §3; `09-phase-1-observer.md` — PulseOS :4317 host, PulseCore graph as a component |
| 4 — "no action surface" rules | `03-neuralos-dashboard.md` hard rules; `09-phase-1-observer.md` safety section |
| 5 — schema-first + fixtures | `06-event-schema.md`; `events/` fixtures; `09` implementation order |

The full raw transcript is at `/tmp/pulseos-codex-review.log` for this session;
its substance is captured above.

## Governance note

Codex reviewed **architecture and scope** — it does not approve action
capability. Any move past Phase 2 (real phone, approvals surface, execution)
still requires the Phase 6 Action-Layer Safety Model to be signed by Parth.
Codex critiques; Parth's sign-off is final.
