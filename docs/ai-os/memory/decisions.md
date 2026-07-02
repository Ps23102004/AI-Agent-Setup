# Decisions

Decisions that shape the workflow, newest first. Each: date · decision ·
rationale.

## 2026-05-17 — Curated agent set, not an agent pack

Eight curated roles (`../agent-roster.md`); seven read-only native subagents.
**Why:** large "agency" packs of 100+ agents are inspiration, not architecture
— they add maintenance cost and confusion without value. Add an agent only for
a real recurring gap.

## 2026-05-17 — Reconcile agents, do not duplicate

Kept the 5 existing native agents, added only `research-scout` and
`workflow-critic`. **Why:** the mission's recommended names overlapped the
existing agents; creating all 8 fresh would have produced the duplicated junk
the mission explicitly rejects.

## 2026-05-17 — Obsidian updates: draft in repo + apply to vault

Workflow notes are drafted under `docs/ai-os/obsidian/` (version-controlled)
and then applied to the vault. **Why:** keeps a committed record while still
updating live memory; agents/MCP still never auto-write the vault.

## 2026-05-17 — Phase 6 stays design-only

No action-layer implementation until Parth answers the §13 open decisions and
signs §16. **Why:** the agent that drafts the control plane must not
self-certify it (governance invariant).

## 2026-05-16 — Action capability is gated behind Phase 6

The 13-phase roadmap front-loads read-only value (2A–5) and treats Phase 6 —
the Action-Layer Safety Model — as the mandatory unlock for any execution.
**Why:** avoid both a pretty dashboard with no execution layer *and* unsafe
autonomy.

## 2026-05-12 — OpenClaw outbound IO rejected

Per vault `Phase 6 Decision`, OpenClaw outbound IO is rejected; re-evaluation
is forbidden except under a future operator-authorized phase that re-opens it.
(OpenClaw is referred to as "Hermes" in user-facing docs/UI as of 2026-07-02 —
same gateway, same rejection, still standing.)

## (standing) — Codex is the Tier 1 planner/reviewer gate

Risky/complex work is planned and reviewed by the real Codex CLI before Claude
Code executes. Claude must never simulate Codex. Human sign-off is final for
governance/safety changes.
