# AI OS — Active Workflow Index

The single source of truth for **what is live, what is blocked, and what is
planned** in Parth's AI workflow. If a component is not listed as *active*
here, treat it as not available regardless of what older notes say.

- **Maintained:** 2026-05-17
- **Companion docs:** `all-phase-roadmap.md` (phasing), `agent-roster.md`
  (roles), `governance/` (safety contract), `phase-6-action-layer-design.md`
  (the action gate — design only), `pulseos/` (the orchestration-layer /
  dashboard design — design + schema, observation-only).

---

## Current operating mode

> **READ-ONLY / ADVISORY OBSERVATORY.**
> Phases 2A–5 are complete. The AI OS can *observe, plan, analyse, retrieve,
> and advise*. It cannot *act*. There is no live action execution, no task
> dispatch, no autonomous loop, and no dashboard action button anywhere in the
> repo. The action layer (Phase 6+) is **design-only** and blocked until Parth
> answers the Phase 6 open decisions and signs the verdict block.

---

## The active workflow

```
User
  → AI Workflow Router            (/ai-workflow, /workflow — classify + route)
  → Codex planning / review gate  (real Codex CLI — Tier 1 planner + reviewer)
  → Claude Code execution operator(edits files within explicit task scope)
  → GitNexus repo graph           (impact / blast-radius before code edits)
  → GitHub / Docker / test tools  (operator-invoked, human-confirmed)
  → Obsidian memory / logging     (durable record after major work)
  → Gemini / Grok research layer  (research + critique, where applicable)
  → Local LLM fallback layer      (advisory drafts only — ai-os-llm-router)
  → Pulse dashboards              (observation-only UI)
  → Phase 6 action layer          (design-only — human-gated, not built)
```

Every risky or non-trivial step passes the Codex gate **before** execution and
a GitNexus impact check **before** any code edit.

---

## Active components

| Component | Role | Status |
|-----------|------|--------|
| Claude Code | Execution operator — edits files in explicit task scope | Active |
| Codex CLI (`gpt-5.5`) | Tier 1 planner + reviewer; final pre-commit gate | Active |
| GitNexus | Repo graph, impact analysis, change detection | Active |
| Obsidian vault | Durable human-readable memory + logging | Active |
| `.claude/agents/` | 7 read-only native subagents (observe / plan only) | Active · read-only |
| `.claude/skills/` + `commands/` | Reusable protocols and slash commands | Active |
| `ai-os-mcp` | 8 read-only MCP servers (status / health / inventory) | Active · read-only |
| `ai-os-rag` | Obsidian RAG retrieval — cited, never writes the vault | Active · read-only |
| `ai-os-llm-router` | Advisory local-LLM routing (Ollama, loopback-only) | Active · advisory |
| PulseOS / PulseCore | Health + orchestration dashboards | Active · observation-only |
| Gemini / Grok | Research + critique layer (browser-session connectors) | Active · advisory |

## Blocked components (design-only — gated behind Phase 6)

| Component | Why blocked |
|-----------|-------------|
| Action Gateway / approval service | Phase 6 design only — awaiting Parth's §13 answers + §16 verdict |
| MCP action servers (file / git / shell / Obsidian-write) | Phase 7 — needs Phase 6 implemented + tested |
| PulseCore action buttons | Phase 6 §11 — PulseCore stays observation-only until the action model exists |
| Autonomous / continuous write loops | No human-gated execution path exists; categorically blocked |
| Background agent daemon / scheduled dispatch | Same — no unattended execution |
| External sends (messages / API writes) | Phase 10 — after Phase 6 |
| `ai-maestro` dashboard terminal streaming | `node-pty` real-shell capability — observation-only until Phase 6 |

## Future components (planned, not started)

| Component | Phase |
|-----------|-------|
| RuFlo parallel execution | 8 — read-only telemetry first; execution after 6 + 7 |
| Octogent specialist sessions | 9 — read-only inventory first; sessions after 6 + 7 |
| Hermes (OpenClaw) external IO | 10 — read-only first; **outbound IO currently REJECTED** per vault `Phase 6 Decision` |
| Multi-agent governance runtime | 11 |
| Controlled autonomy experiments | 12 — sandbox only |
| Production hardening | 13 |

---

## Safety gates (binding)

1. **Codex gate** — risky/complex work is planned and reviewed by the real
   Codex CLI before Claude Code executes. Claude must never simulate Codex.
2. **GitNexus gate** — no function/class/method edit without a prior
   `gitnexus_impact` check; `gitnexus_detect_changes()` before every commit.
3. **Phase 6 gate** — no action-capable capability ships until the
   Action-Layer Safety Model is reviewed, its open decisions answered, and the
   verdict block signed by Parth.
4. **Human sign-off** — governance and safety changes may be Codex-critiqued
   but only a human can approve them. Agents never self-certify the control
   plane.
5. **Read-only posture** — MCP servers, RAG, local LLMs, and dashboards are
   read-only / advisory. Mutation attempts fail closed.

## Tool responsibilities

| Tool | Responsibility | Must not |
|------|----------------|----------|
| Claude Code | Execute scoped repo work; write docs/logs; run tests after approval | Act outside task scope; self-approve; simulate Codex |
| Codex CLI | Plan, review, judge safety; final gate before commit/push | Execute or edit code |
| GitNexus | Impact, blast radius, change scope | — |
| Obsidian | Durable memory + logs | Be auto-written by agents/MCP (operator applies) |
| Local LLMs | Advisory drafts / critique | Approve production changes; call action tools |
| PulseOS / PulseCore | Display state, health, proposals | Execute anything |
| RuFlo / Octogent / Hermes (OpenClaw) | (dormant) | Run until Phase 6 + their own gates |

---

## How to use this index

- Onboarding a session: read this file first, then `agent-roster.md`.
- Proposing new capability: locate it above. If *blocked* or *future*, it needs
  its phase gate — do not implement it early.
- A note elsewhere claims a capability is live: this index wins. If they
  conflict, the other note is likely a deprecated workflow — see
  `memory/deprecated-workflows.md`.
