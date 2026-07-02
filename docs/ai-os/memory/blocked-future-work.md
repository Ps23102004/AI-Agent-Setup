# Blocked / Future Work

Work deliberately deferred. Each entry names the gate that unblocks it. Do not
implement anything here early.

## Blocked by the Phase 6 human-review gate

The Phase 6 Action-Layer Safety Model is **design-only**. Until Parth answers
the 10 open decisions (`../phase-6-action-layer-design.md` §13) and signs §16,
all of the following stay blocked:

- Action Gateway, approval service, scope tokens, audit log runtime.
- MCP action servers — file / git / shell / Obsidian-write (Phase 7).
- PulseCore action buttons — PulseCore stays observation-only (§11).
- `ai-maestro` real-terminal streaming / agent control.
- Autonomous or continuous write loops.
- Background agent daemon, scheduled/unattended dispatch.
- External sends — outbound messages, API writes.
- Reusable approvals, broad/persistent scope tokens.

## Future phases (planned, after Phase 6)

| Work | Phase | Gate |
|------|-------|------|
| Limited MCP action servers | 7 | Phase 6 implemented + tested |
| RuFlo parallel execution | 8 | Read-only telemetry first; execution after 6 + 7 |
| Octogent specialist sessions | 9 | Read-only inventory first; sessions after 6 + 7 |
| Hermes (OpenClaw) external IO | 10 | Read-only first; **outbound IO currently REJECTED** (vault `Phase 6 Decision`) |
| Multi-agent governance runtime | 11 | Phase 6 primitives exist |
| Controlled autonomy experiments | 12 | Sandbox only; governance runtime enforcing |
| Production hardening | 13 | Final phase |

## Local LLM layer — planned expansion

The `ai-os-llm-router` is live (advisory). Planned, not yet done:

- Evaluation harness comparing local vs frontier output quality per task type.
- Task taxonomy + risk-based routing rules.
- Local models stay **advisory** — they cannot approve production changes;
  Codex/Claude/human review still required.
