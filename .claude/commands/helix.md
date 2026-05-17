---
description: Run the Project Helix workflow — plan, execute, review a Helix task
argument-hint: [task ref or repo]
---

You are running the **Project Helix** workflow. Target: $ARGUMENTS

## Binding rules
- Helix repos are **read-only** from this global setup. Only edit inside a Helix
  repo when explicitly invoked there, under its own `CLAUDE.md`.
- Never mix Helix workspaces (`[sol]`, `[f2p]`, `[meta]`). Stop and ask if a
  change appears to span them.
- Follow the Helix Task SOP in the vault.

## Steps
1. **Orient** — run `ai-helix` for paths + the workflow reminder. Read the Helix
   Task SOP under `~/AI-Brain/Obsidian-Vault/10 - SOPs/`.
2. **Locate** — identify the target Helix repo and its task note under
   `04 - Project Helix/`.
3. **Impact** — `gitnexus-start <repo>`, then `gitnexus impact <symbol>` for the
   blast radius before any edit.
4. **Plan** — hand the task to **Codex** for a Helix-compliant execution plan.
5. **Execute** — implement inside the Helix repo, obeying its own `CLAUDE.md`.
6. **Review** — **Codex** reviews the diff for Helix workflow compliance (final
   gate before commit).
7. **Log** — append an Obsidian entry per the logging rules.

The full contract is in `prompts/helix.md`. Confirm the target before any write.
