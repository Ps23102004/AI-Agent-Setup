---
type: template
template-for: session-bootstrap
created: 2026-05-11
tags: [ai-setup, phase-3a, session-bootstrap, recovery]
---

# Phase 3A — Session Bootstrap

Drop-in reminder for a fresh Claude (or operator) session resuming Phase 3A or later. The vault is the source of truth — **do not** replay giant chat history.

Canonical location: `~/AI-Agent-Setup/templates/phase3a-session-bootstrap.md`. Vault pointer: `AI Setup/Templates/Phase 3A Session Bootstrap.md`.

## Step 0 — Read these files (in order)

1. `~/AI-Brain/Obsidian-Vault/AI Setup/Phase 2 Final State.md`
2. `~/AI-Brain/Obsidian-Vault/AI Setup/Phase 3A Startup.md` (existing entry guide)
3. `~/AI-Brain/Obsidian-Vault/AI Setup/Phase 3A Final State.md` (when present)
4. Top 3 entries of `~/AI-Brain/Obsidian-Vault/AI Setup/04 - Installation Log.md`
5. `~/AI-Brain/Obsidian-Vault/AI Setup/Operational Rules.md`
6. `~/AI-Brain/Obsidian-Vault/AI Setup/Known Limitations and Deferred Systems.md`

## Step 1 — Confirm forbidden systems

The following are **NOT** allowed until an explicit new-phase authorization:

- RuFlo, Pulse, Octogent, OpenClaw
- Mode C / autonomous submit loops
- Always-running agents, daemons, watchers, cron jobs
- Heavy dashboards
- Advanced browser automation beyond Mode B v1 + Autobrowse v0.1
- Helix cross-workspace touches
- Shell-rc edits without explicit per-edit approval
- New global installs without per-tool approval

## Step 2 — Confirm helper availability

Run:

    bash ~/AI-Agent-Setup/scripts/workstate.sh

Expect the `scripts:` block to list the Phase 3A helpers as `[x]`. Any `[ ] not installed` row is a known gap, not a regression — cross-reference [[Phase 3A Final State]] (when present) or [[Phase 3A Startup]].

## Step 3 — Confirm Codex gate readiness

- Codex CLI is the binding planner + reviewer for code / Helix / personal tasks.
- Known weak point: Codex CLI mangles bare model-name lookalikes (`opus-4`, `py_compile`, etc.) and line-leading `--flag` tokens in prompt bodies. Scrub prompts before sending.
- Sanitizer helper (`codex-prompt-sanitize.py`) is currently **deferred** — see install-log 2026-05-11 entry.

## Step 4 — Use the Obsidian vault, not chat history

- Vault is durable; chat is ephemeral.
- For state, read the vault notes above.
- For workflow, type `/ai-workflow <task>` to begin.

## Step 5 — When unsure, stop and surface

The default is to halt and ask the operator rather than improvise. Codex blocks are binding; do not override.

## Related
- Hub: [[00 - AI Operating System Hub]]
- Phase 2 snapshot: [[Phase 2 Final State]]
- Phase 3A entry guide: [[Phase 3A Startup]]
- Phase 3A close-out: [[Phase 3A Final State]] (when present)
- Rules: [[Operational Rules]]
- Deferred: [[Known Limitations and Deferred Systems]]
- Review packet: [[Templates/Codex Review Packet]] (when present)
- Log: [[04 - Installation Log]]
