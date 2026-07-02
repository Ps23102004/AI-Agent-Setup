# PulseOS Tool Audit

The current state of every tool PulseOS depends on or visualizes, classified
for PulseOS planning. Audit date 2026-05-17 (repo + Obsidian vault).

**Categories:** `ACTIVE NOW` (runnable + working) · `USE IN DESIGN ONLY`
(reference / stub — inform the design, do not wire) · `NEEDS FIX` (present but
broken/incomplete) · `KEEP LATER` (real but deliberately deferred) ·
`REJECT / ARCHIVE` (not for PulseOS).

## Summary

| Tool | Location | State | Class | PulseOS role |
|------|----------|-------|-------|--------------|
| **GitNexus** | global npm + `.gitnexus/` | Indexed, CLI + `:4747` work | **ACTIVE NOW** | GitNexus rail; collector P2 |
| **Codex CLI** | `~/.npm-global/bin/codex` v0.130.0 | Verified this session (exit 0) | **ACTIVE NOW** | Codex rail; observed actor |
| **Local LLM** | `llm-router/` + Ollama | Advisory routing live, loopback-only | **ACTIVE NOW** | Local LLM rail; deferred → P3 |
| **PulseOS dashboard** | `tools/dashboard/pulseos` (:4317) | Next.js, read-only collectors live | **ACTIVE NOW** | **The host surface** |
| **PulseCore** | `tools/dashboard/pulse-core` (:4318) | Next.js, read-only graph, Codex-reviewed MVP | **ACTIVE NOW** | Embedded graph component (not a separate app) |
| **Obsidian vault** | `~/AI-Brain/Obsidian-Vault/` | `06 - AI Setup/` active | **ACTIVE NOW** | Memory rail; world model |
| **`.claude/` agents + skills** | `.claude/agents` (7), `.claude/skills` | Read-only Phase 2A | **ACTIVE NOW** | Rail definitions / protocols |
| **OpenClaw** | `tools/orchestration/openclaw-official` | Gateway runs (:18789); iMessage crash-loops | **NEEDS FIX** | Phone rail backend (see `07`) |
| **ai-maestro** | `tools/dashboard/ai-maestro` | Vendored standalone dashboard | **USE IN DESIGN ONLY** | Reference for observation UI; do not integrate |
| **MCP servers** | `mcp/servers/*` | 8 stubs, `runnable:false` | **USE IN DESIGN ONLY** | Future read-only data source (Phase 2D) |
| **RuFlo** | `tools/orchestration/ruflo` | Vendored, CLI builds, **dormant** | **KEEP LATER** | Dormant node on Canvas; roadmap Phase 8 |
| **Octogent** | `tools/orchestration/octogent-dashboard` | Vendored, CLI works, **dormant** | **KEEP LATER** | Dormant node; roadmap Phase 9 |

## Notes per tool

- **GitNexus / Codex CLI / Local LLM / Obsidian / `.claude`** — the working
  backbone. PulseOS observes them; in P1 via fixtures, in P2 via read-only
  collectors. None is invoked *by* PulseOS.
- **PulseOS dashboard** — the single host (`:4317`). All PulseOS UI work lands
  here (Codex review §3).
- **PulseCore** — runnable and good; in PulseOS it becomes the **embedded
  node-graph component** inside the host, not a competing dashboard. Its
  read-only, no-synthetic-telemetry rules carry over unchanged.
- **OpenClaw** — the gateway process runs, but the iMessage provider
  crash-loops (Full Disk Access) and `global-agent` is missing from `dist/`.
  Phone reporting stays **mock** until `07-phone-reporting.md`'s checklist is
  cleared. Show the node as `degraded` with the real reason. Only `imessage`
  is a configured channel — there is no WhatsApp channel anywhere in this
  repo or the vendored gateway config.
- **ai-maestro** — a capable standalone product, but it ships a `node-pty`
  real-terminal control surface. Borrow its *observation* layout ideas; do not
  wire it in. Its control features are Phase-6-gated.
- **MCP servers** — all 8 are Phase-2A skeletons (`runnable:false`). When the
  read-only MCP servers land (Phase 2D), they become a cleaner collector
  source than ad-hoc file reads — but PulseOS P1 does not need them.
- **RuFlo / Octogent** — vendored and buildable but **not running**. PulseOS
  renders them as honest `dormant` nodes. Orchestration use is Phases 8–9,
  after the Phase 6 action gate.

## Known discrepancy — two phase schemes

The vault's `Known Limitations and Deferred Systems.md` records RuFlo /
Octogent / OpenClaw as "activated Phase 12" under the **old vault phase
scheme**; the repo's `all-phase-roadmap.md` places them at Phases 8–10 under
the **AI-OS scheme**. These schemes do not correspond — see
`../memory/deprecated-workflows.md`. For PulseOS, the operative facts are the
**State** column above (dormant vs running), not either phase label.

## What this means for PulseOS Phase 1

Everything PulseOS P1 needs is `ACTIVE NOW` or fixture-able. Nothing in
`NEEDS FIX` / `KEEP LATER` blocks P1, because P1 uses **fixture data only** —
the broken/dormant tools appear as honest nodes (`degraded` / `dormant`) and
their real wiring waits for their own gates.
