---
title: AI-OS Curated Workflow Upgrade
type: note
created: 2026-05-17
tags: [ai-setup, workflow, agents, memory]
---

# AI-OS Curated Workflow Upgrade

A consolidation pass that installed the **useful** parts of the
Instagram-inspired Claude Code / Pulse / multi-agent setups into the real AI
OS — and filtered out the hype. Done 2026-05-17. Docs/workflow only; no
runtime code changed; nothing executable added.

## What was installed

- **Active workflow index** — `docs/ai-os/active-workflow-index.md`: the single
  source of truth for what is live, blocked, and future. If a note conflicts
  with it, the index wins.
- **Curated agent roster** — `docs/ai-os/agent-roster.md`: eight roles, each
  mapped to a concrete implementation. Two new read-only native agents added
  (`research-scout`, `workflow-critic`); now seven total.
- **Workflow memory** — `docs/ai-os/memory/`: active-projects, decisions,
  installed-tools, blocked-future-work, session-logs, workflow-rules,
  deprecated-workflows.
- **`workflow-audit` skill** — protocol for keeping workflow docs coherent
  (keep / keep-later / reject / archive).
- **Instagram audit** — `docs/ai-os/research/instagram-ai-workflow-audit.md`:
  blunt verdict on each borrowed idea.

## What was rejected

- Large multi-agent "agency" packs — inspiration, not architecture.
- "Conscious / sentient AI" framing — branding, kept out of all AI OS docs.

## What stays blocked (Phase 6)

Dashboard action buttons, continuous write loops, autonomous dispatch, the
`ai-maestro` real-terminal control surface, and all action execution remain
**design-only** until the [[AI-OS Phase 6 - Action-Layer Safety Model Design]]
open decisions are answered and its verdict block is signed. PulseCore stays
observation-only.

## Current operating mode

**Read-only / advisory observatory.** The AI OS can observe, plan, analyse,
retrieve, and advise — it cannot act. Phases 2A–5 complete; Phase 6+ gated.

## Related

- [[00 - AI Operating System Hub]]
- [[01 - Tool Roadmap]]
- [[AI-OS Phase 6 - Action-Layer Safety Model Design]]
- [[04 - Installation Log]]
- Repo: `docs/ai-os/active-workflow-index.md` · `docs/ai-os/agent-roster.md` ·
  `docs/ai-os/memory/`
