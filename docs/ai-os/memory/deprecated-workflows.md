# Deprecated Workflows

Old or superseded workflow content, kept as history. Nothing here is active.
For what *is* active, see `../active-workflow-index.md`.

> Nothing in this file is deleted — it is marked, not removed. Deletion is a
> separate, deliberate decision.

## Two parallel phase-numbering schemes

The Obsidian vault uses an **older phase scheme** (`Phase 2`–`Phase 11`,
including `Phase 11-A`…`11-F`) from the pre-AI-OS build. The repo uses the
**current AI-OS roadmap** (`Phase 2A`–`Phase 13`). These do **not** correspond.

- **Authoritative:** the AI-OS roadmap — `../all-phase-roadmap.md`.
- **History:** the vault `Phase N` notes describe earlier exploration and
  remain valid as a record. When they describe a *current* capability, defer
  to the active workflow index instead.

## Superseded / inactive items

| Item | Status | Replaced by |
|------|--------|-------------|
| `.claude/subagents/` (legacy AI Council role docs) | Reference only — untouched | `../agent-roster.md` + `.claude/agents/` |
| Old `subagents/codex-reviewer.md` vs `codex-planner-manager.md` | Flagged duplicate (vault log, 2026-05-10) | `agents/codex-reviewer.md` + Codex CLI |
| Hermes (OpenClaw) outbound IO | Rejected | None — re-evaluation forbidden except a future authorized phase |
| `tools/dashboard/ai-maestro/` action/terminal features | Parked, untracked | Observation-only model; action gated to Phase 6 |
| Pre-AI-OS browser/autobrowse council automation notes | History | `/ai-workflow` + the curated roster |

## How to deprecate something

Use the `workflow-audit` skill. Mark the item here with date + reason + what
replaces it. Never hard-delete on a first pass — archive, then decide.
