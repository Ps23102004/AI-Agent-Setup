# `.claude/hooks/` — Hook Examples (inert templates)

This directory holds **example hook scripts only**. They are templates, not
active automation.

## Status: INERT

- The `*.example.sh` files are **not registered** anywhere. Claude Code only
  runs hooks listed in a `settings.json` `hooks` block — and Phase 2A creates
  **no `settings.json`** and adds no hook configuration.
- The example files are **not marked executable**. They will not run.
- They make no changes: no `eval`, no executing incoming commands, no network
  calls, no secret access, no repo mutation. They only observe and exit `0`.

## What a hook is

Claude Code hooks are shell commands the harness runs at lifecycle points
(`PreToolUse`, `PostToolUse`, `Stop`, …). A hook receives a JSON event on
stdin and signals via exit code (`0` = allow, non-zero = block) or by printing
JSON. See the Claude Code hooks documentation.

## To actually use one (NOT done in Phase 2A)

Activating a hook is a deliberate, separate step — intentionally out of scope
for Phase 2A:

1. Review and adapt the example script.
2. `chmod +x` it.
3. Register it in `.claude/settings.json` under `hooks`.

Phase 2A does none of this. Hook activation belongs to a later phase with
explicit review — see `docs/ai-os/all-phase-roadmap.md`.

## Files

- `safe-pretooluse.example.sh` — inert `PreToolUse` example (observe + allow).
- `safe-posttooluse.example.sh` — inert `PostToolUse` example (observe only).
