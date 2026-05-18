# Phase 2A Report — Agent Development Kit Foundation

Phase 2A delivered the **inert Agent Development Kit foundation** for the AI OS
— repo structure, safe templates, and documentation only. No runtime wiring,
no execution power, no autonomy.

## Codex review #1 — Phase 2A manifest

**Verdict: MODIFY.** Approved only as an inert ADK foundation. Key rulings,
all enforced in this implementation:

- `.claude/agents/*.md` are *native, loadable* Claude Code subagents — each must
  declare **minimal read-only tools**; `tools` is never omitted.
- New `.claude/agents/` **coexists** with the legacy `.claude/subagents/`; the
  legacy directory is not migrated, renamed, or deleted.
- Hooks ship as inert `*.example.sh` only — no `settings.json`, not executable.
- Each `mcp/servers/<name>/` contains exactly `README.md` + `manifest.stub.json`
  with `runnable: false`.
- `test-runner` renamed to `test-planner` (a runner implies Bash execution).
- Root `README.md` / `ARCHITECTURE.md` deferred (not created).
- Added `.claude/agents/README.md` (Codex-recommended) for the agent contract.

## Codex review #2 — all-phase master roadmap

A 13-phase roadmap (Phase 2A → Phase 13 Production Hardening) with per-phase
safety gates. Action / control / autonomy capabilities are planned but deferred
behind **Phase 6 — the Action-Layer Safety Model**. Full roadmap:
`all-phase-roadmap.md`.

## Implemented now (Phase 2A)

- `.claude/CLAUDE.md` — additive update (ADK section + expanded layout).
- `.claude/agents/` — 5 read-only native subagents + `README.md`.
- `.claude/skills/` — 8 protocol `SKILL.md` directories.
- `.claude/commands/` — 6 slash-command templates.
- `.claude/hooks/` — `README.md` + 2 inert `*.example.sh` templates.
- `mcp/` — `README.md` + 7 server skeletons (`README.md` + `manifest.stub.json`).
- `docs/ai-os/` — 6 architecture/roadmap docs (incl. this report).

## Deferred (Phases 2B – 13)

Governance spec (2B), MCP skeleton infra + read-only servers (2C/2D), Obsidian
/ RAG memory (3), local-LLM routing (4), PulseCore read-only orchestration view
(5), the Action-Layer Safety Model (6), action MCP servers (7), RuFlo (8),
Octogent (9), OpenClaw IO (10), governance runtime (11), controlled autonomy
(12), production hardening (13). See `all-phase-roadmap.md`.

## Validation results

- `git status` — only Phase 2A paths changed; pre-existing untracked items
  excluded from the commit.
- File counts — 5 agents + README, 8 skills, 6 commands, 3 hook files, 7 MCP
  server skeletons, 6 docs, 1 additive `CLAUDE.md` edit.
- All 7 `manifest.stub.json` — valid JSON, each contains `"runnable": false`.
- Hook scripts — `bash -n` syntax clean; permissions `-rw-r--r--` (not
  executable).
- No `.claude/settings.json` created; no hook registration.
- No PulseCore / PulseOS runtime files modified.
- Legacy `.claude/subagents/` untouched.

## Safety constraints enforced

Read-only agent tools · inert non-executable hooks · no `settings.json` · all
MCP stubs `runnable: false` · no runnable server code · no live control buttons
· no subprocess execution · no autonomous dispatch · no secrets · no Obsidian
note contents exposed · PulseCore unchanged and still read-only · legacy
`subagents/` preserved.

## Commit

`feat(ai-os): add agent development kit foundation` — the commit hash is
recorded in the Obsidian install log
(`06 - AI Setup/04 - Installation Log.md`). Not pushed.

## Next recommended phase

**Phase 2B — Governance & Safety Specification** (docs/templates only): the
authority model, approval matrix, scope model, audit-log schema, and
kill-switch design that every later action phase depends on.
