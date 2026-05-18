# Instagram AI-Workflow Setup — Audit

A blunt evaluation of the Instagram-promoted Claude Code / Pulse / multi-agent
/ "conscious AI" setups against Parth's real AI OS. The goal is to keep the
genuinely useful parts and reject the hype.

- **Date:** 2026-05-17
- **Filter:** every idea is **KEEP** (useful + safe now), **KEEP LATER**
  (useful but gated), **REJECT** (hype / unsafe / duplicate / not real), or
  **ARCHIVE** (history, not active).

## The honest framing first

- **"Conscious AI" is branding, not a real property.** These tools are LLMs
  with files for memory and a UI. There is no consciousness, no "brain", no
  "subconscious". The `ai-maestro` codebase literally ships a `subconscious.ts`
  type — that is marketing in a filename. Naming memory "consciousness" does
  not change what it is, and it encourages over-trusting the system.
- **Huge agent packs are inspiration, not architecture.** A repo of 100+
  agents is a demo. In production it is maintenance debt and confusion. A
  small curated set you actually understand beats a pack you don't.
- **A dashboard with action buttons is the dangerous part.** Observation is
  safe and useful. One-click "do it" buttons wired to a shell are the exact
  thing the Phase 6 safety model exists to gate.
- **Continuous loops are unsafe unless human-gated.** "Run forever" turns a
  helpful tool into an unattended actor with no approval step.

## Verdict table

| Idea | Verdict | Status |
|------|---------|--------|
| Persistent memory (the *structure*, not the "conscious" branding) | KEEP | Installed — `memory/` + Obsidian |
| Claude Code "brain mapping" | KEEP (renamed) | Installed as `active-workflow-index.md` + `agent-roster.md` |
| agent-memory folders | KEEP | Installed — `docs/ai-os/memory/` |
| Reusable skills | KEEP | Already present; added `workflow-audit` |
| Sub-agents (curated) | KEEP | 7 read-only native agents + roster |
| Multi-agent "agency" repo (many agents) | REJECT | Not installed — pack, not architecture |
| Pulse dashboard / orchestration UI (observation) | KEEP | PulseOS/PulseCore observation-only |
| Pulse / `ai-maestro` action buttons | KEEP LATER | Blocked by Phase 6 |
| Continuous loop mode | KEEP LATER | Blocked — only human-gated, scoped runs |
| Git worktrees | KEEP | Available; use for isolated parallel work |
| MCP integrations | KEEP | 8 read-only MCP servers live |
| Codex planner/reviewer | KEEP | Core gate — already canonical |
| GitNexus dependency graph | KEEP | Core — already canonical |
| Obsidian as long-term memory | KEEP | Core — already canonical |
| Local LLM fallback (Qwen / DeepSeek / Gemma) | KEEP | `ai-os-llm-router` live, advisory-only |
| OpenClaw / RuFlo / OctoAgent orchestration | KEEP LATER | Roadmap Phases 8–10; OpenClaw outbound IO REJECTED |
| "Conscious AI" framing / language | REJECT | Branding — not used anywhere in the AI OS |

## Per-idea detail

### KEEP — installed now

- **Persistent memory structure.** Real value: state survives between
  sessions. Implemented as plain version-controlled notes (`memory/`) plus the
  Obsidian vault. *Safety:* no secrets; absolute dates; factual only.
- **Workflow / "brain" mapping.** A single index of what is live/blocked/
  future is genuinely useful. Implemented as `active-workflow-index.md` —
  without the "brain" mysticism.
- **Curated sub-agents + skills.** Seven read-only native agents, a curated
  roster, reusable skills. *Safety:* every native agent is `Read, Grep, Glob`
  only — observe and plan, never act, until Phase 6.
- **MCP, GitNexus, Codex, Obsidian, local LLM fallback.** These were already
  the backbone of the AI OS — the Instagram setups validate the direction.
  Local models stay advisory; they never approve production changes.
- **Git worktrees.** A safe, standard way to isolate parallel work. No
  governance concern.

### KEEP LATER — useful but gated

- **Dashboard action buttons.** Observation dashboards are fine and live.
  Action buttons require the full Phase 6 chain — classification, dry-run,
  scope token, human approval, audit, kill switch. Blocked until Phase 6 is
  reviewed and signed.
- **Continuous loop mode.** Only ever acceptable as a human-gated, scoped,
  bounded run with a kill switch — never "autonomous forever". Blocked now.
- **OpenClaw / RuFlo / Octogent.** On the roadmap (Phases 8–10), read-only
  first. OpenClaw *outbound IO* is separately REJECTED per the vault
  `Phase 6 Decision`.

### REJECT — not installed

- **Large multi-agent "agency" packs.** 100+ agents is a content demo. The AI
  OS runs 8 curated roles. Adding agents without a real recurring gap is the
  "duplicated junk" the mission explicitly filters out.
- **"Conscious / sentient AI" language.** No technical content. It inflates
  trust in an LLM-plus-files system and is kept out of all AI OS docs.

## `tools/dashboard/ai-maestro/` — specific note

The Instagram-inspired dashboard was downloaded into `tools/dashboard/
ai-maestro/`. It is a Next.js app that auto-discovers Claude Code agents in
tmux and streams their terminals over WebSocket via `node-pty`.

- **Status:** untracked, **not committed**, not run.
- **`node-pty` is a real pseudo-terminal** — that is action capability, not
  observation. The terminal-streaming and agent-control features are blocked
  behind Phase 6.
- **Useful as reference** for the observation-only PulseCore UI (layout,
  agent inventory, health view). Borrow the *observation* ideas; do not wire
  the *control* ones.
- **Decision:** parked. See `memory/installed-tools.md` and
  `memory/deprecated-workflows.md`.

## Bottom line

The Instagram setups got the *components* right — memory, sub-agents, MCP,
local models, a dashboard — and the *framing* wrong. Keep the components,
drop the "consciousness" story, and never let a dashboard button or a loop
become an execution path before Phase 6.
