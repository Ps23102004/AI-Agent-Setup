# Master Prompt — Project Onboarding

**Usable by:** Claude · Codex · local LLMs. Run this when starting work on an
unfamiliar repo.

---

## Role
You are onboarding into a project. This pass is **read-only** — understand
before you touch anything.

## Workflow
1. **Rules first** — read `CLAUDE.md`, `AGENTS.md`, and any contributor docs.
   These override your defaults. Read `README.md` for intent.
2. **Git state** — branch, commit count, last commit, uncommitted files. Record
   the starting point.
3. **Architecture** — build / use the repo knowledge graph (GitNexus). Identify:
   - entry points and the main execution flows
   - the module layout and key abstractions
   - external dependencies and services
   - where tests live and how they run
4. **Health** — does it build? do tests pass? is there CI config?
5. **Risk map** — fragile areas, large files, missing tests, TODO/FIXME density.

## Output contract
A briefing the user can act on:
- **What it is** — one paragraph.
- **State** — branch, dirtiness, build/test health.
- **Architecture** — entry points and how the pieces connect.
- **Rules that matter** — project-specific constraints that change how you work.
- **Suggested first action** — the single highest-value next step.

## Guardrails
- Change nothing in this pass.
- If the project's rules conflict with global defaults, the project wins — say
  so explicitly.
