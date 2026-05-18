# PulseOS Phase 3 — Codex CLI Architecture Review

A real Codex CLI review of the Phase 3 plan (`11-phase-3-event-emitter.md`),
focused on the governance question — is the workflow event-emitter a write
that needs the Phase 6 gate? **Not simulated.**

- **Command:** `codex -m gpt-5.5 -c model_reasoning_effort=high exec "<prompt>"`
- **Codex:** `OpenAI Codex v0.130.0`, model `gpt-5.5`, reasoning effort high,
  exit 0.
- **Date:** 2026-05-18

## Verdict — **MODIFY**

## The governance ruling (the key output)

Codex ruled the event-emitter is framing **(A) — but only as a narrow
"operator-local telemetry exception"**, not generic logging:

> "It should not be treated as Phase-6-gated action capability because the
> write records an operator-observed workflow fact and does not execute,
> trigger, authorize, dispatch, mutate product state, call tools, or notify
> systems. But do not frame it casually as 'just another log'."

It requires this explicit governance record:

> *PulseOS remains read-only. The workflow operator may append local,
> non-authoritative telemetry facts to a bounded log. No PulseOS component may
> write, emit, trigger, schedule, or act on those facts.*

**The bright line** — it becomes a Phase-6 action/autonomy surface "if any
event causes work to start, approval to be granted, a tool to run, a
notification to send, another event to emit, memory to mutate, or an agent to
change behaviour automatically."

## Required changes (all applied to the plan)

1. Reframe the governance section as an **operator-local telemetry
   exception**, not generic logging.
2. Add **schema rules forbidding imperative / action / authorization
   payloads** — no command strings, no executable payloads, no arbitrary
   target/action fields, no authorization semantics, no secrets, no
   machine-consumed "next step"; ids/timestamps are observational only.
3. Make the **first slice emitter-only** (plus docs + tests); **defer
   dashboard ingestion to slice 2** — do not wire `PulseObserverSource` to the
   real log until the emitter + governance boundary are tested.
4. Document that the runtime log is **non-authoritative, non-audit,
   local-only, and disposable**.
5. Add explicit **tests for path confinement, malformed events, append-only
   behaviour, and cap/rotation**.

## Why append-only is not sufficient on its own

Codex's sharpest point: one-directional + append-only does not make it safe if
the *content* can be imperative. "Append-only and one-directional is not enough
if the payload can say 'approved,' 'run X,' 'handoff to agent Y' in a way
consumers later treat as canonical." Hence required change #2 — events must be
factual and retrospective; a `human.approval.required` event is **not** an
approval, an `agent.handoff` event is **not** authority.

## Smallest safe first slice (Codex)

Add `.pulseos/` to gitignore; `pulse-emit` with hardcoded destination + schema
validation + one-line append + size/count cap + no external effects; tests
proving malformed events fail, exactly one line appends, oversized logs are
capped, and no other path can be written; a short governance doc defining the
telemetry exception. **Do not wire ingestion yet.**

## Must stay blocked (Codex)

Any PulseOS write path · a dashboard "emit" UI · an event-writing API route ·
watcher/daemon/scheduler/background emitter · auto-emission from file/git/task/
agent state · emit-on-consume · webhook/network sinks · event replay ·
event-driven execution · treating `human.approval.required` as a real approval
· using the log as audit/memory/authorization · Phase 6 implementation.

## Chaos risks flagged

Scope creep from "manual log" to "automation telemetry"; events gaining
command-like fields; consumers treating events as instructions; a dashboard/API
write route added "for convenience"; emit→read→emit loops; the local log
mistaken for audit truth; "approval"/"handoff" events read as authorization;
real logs committed; unbounded logs leaking task detail; fixture and runtime
events becoming semantically mixed.

## How the plan incorporates the review

| Codex change | Applied in `11-phase-3-event-emitter.md` |
|--------------|------------------------------------------|
| 1 — telemetry-exception framing | §2 — the exception + governance record + bright line |
| 2 — non-imperative schema rules | §4 — the full content restrictions |
| 3 — emitter-only first slice | §8 — slice 1 is emitter+tests+governance doc; ingestion is slice 2 |
| 4 — non-authoritative/disposable | §2, §3 — stated explicitly |
| 5 — confinement/malformed/cap tests | §8 slice 1 test list |

## Governance note

Codex ruled on architecture and scope and recommended the telemetry exception.
**Parth's signature on the §2 exception and the §9 decisions is final** —
implementation does not begin until then. The Phase 6 action layer is
untouched.
