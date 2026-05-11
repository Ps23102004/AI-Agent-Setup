---
name: tool-install-check
description: Pre-install gate for any new tool. Verifies user authorization, scope, safety, and logging plan BEFORE running install commands. Always invoke before brew/npm-g/pipx/cargo-install.
---

# Skill: tool-install-check

A **hard gate** that runs before installing any tool. If any check fails, stop and surface the issue.

## When to invoke

- Before any `brew install`, `npm install -g`, `pipx install`, `cargo install`, `gem install`, `pip install --user`, or equivalent.
- Before adding a new MCP server, new Claude Code plugin, or new global hook.
- Before installing browser extensions or system-level agents.

## Checklist

1. **Explicit authorization.** Has the user explicitly approved **this specific tool** in **this session**, or is it on a pre-approved list?
   - If no → stop and ask. Do not proceed.
2. **Scope.** Is the install really required *globally*, or can it be project-local (venv, repo `node_modules`, pinned binary)?
   - Prefer project-local when possible.
3. **Source trust.** Where does it come from? Official registry, signed binary, or random GitHub mirror?
   - Flag anything that isn't an official source.
4. **Network reach.** Does the tool phone home / require API keys?
   - If keys are required, confirm where they will live (env, keychain — never in notes).
5. **Reversibility.** What is the uninstall command? Is uninstall clean?
6. **Conflict.** Does this collide with an existing install (same binary name, same shell hook, same MCP slot)?
7. **Logging plan.** Confirm the entry will be appended to `AI Setup/04 - Installation Log.md` via the `obsidian-log` skill after install completes.

## Output

```
Tool: ...
Authorization: yes / no  (quote where confirmed)
Scope: global / project-local
Source: ...
Network / keys: ...
Uninstall: ...
Conflicts: ...
Logging: planned (target: ...)
Decision: PROCEED / BLOCK
Reason: ...
```

## Rules

- **No proceed without explicit user authorization** in the current session.
- **No secrets discussed in chat.** If a key is needed, state the env var name and the source (keychain / `.env`), nothing more.
- **No "while we're here"** — install only the tool that was asked for.

## Boundaries

- This skill does not install. It only decides.
- The install itself is run by Claude Operator after this gate passes.
