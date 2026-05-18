This entry is appended to the top of the `## Entries` section of
`06 - AI Setup/04 - Installation Log.md`.

---

### 2026-05-17 — AI-OS curated workflow, memory & agent structure

- **Work:** Consolidation pass — installed the useful parts of the
  Instagram-inspired Claude Code / Pulse / multi-agent / memory / dashboard
  setups into the real AI OS, and filtered out the hype. Docs/workflow only —
  no runtime code changed, nothing executable added.
- **Process:** Audited `.claude/` and `docs/ai-os/` against the all-phase
  roadmap and governance spec. Each borrowed idea classified keep / keep-later
  / reject / archive. Two operator decisions confirmed up front: Obsidian
  updates are drafted in-repo then applied to the vault; the agent set is
  *reconciled* (keep the 5 existing native agents, add only what's missing) —
  not a fresh duplicate set.
- **Installed (repo):**
  - `docs/ai-os/active-workflow-index.md` — single source of truth for
    live / blocked / future components, safety gates, tool responsibilities,
    operating mode.
  - `docs/ai-os/agent-roster.md` — curated 8-role roster mapped to
    implementations.
  - `.claude/agents/research-scout.md`, `workflow-critic.md` — 2 new read-only
    native agents (now 7); `agents/README.md` updated.
  - `.claude/skills/workflow-audit/SKILL.md` — workflow audit/cleanup protocol.
  - `docs/ai-os/memory/` — 7 memory docs + README (active-projects, decisions,
    installed-tools, blocked-future-work, session-logs, workflow-rules,
    deprecated-workflows).
  - `docs/ai-os/research/instagram-ai-workflow-audit.md` — blunt verdict doc.
  - `docs/ai-os/obsidian/` — repo-committed drafts of these vault updates.
- **Installed (Obsidian):** this note's companion —
  [[AI-OS Curated Workflow Upgrade]] — plus this log entry; backlink added to
  [[00 - AI Operating System Hub]].
- **Rejected:** large multi-agent "agency" packs (inspiration, not
  architecture); "conscious AI" framing (branding). `tools/dashboard/
  ai-maestro/` parked untracked — its `node-pty` terminal streaming is an
  action capability gated to Phase 6.
- **Problems:** Vault uses an older `Phase 2`–`Phase 11` scheme that does not
  map to the AI-OS `Phase 2A`–`13` roadmap — recorded in
  `docs/ai-os/memory/deprecated-workflows.md`; roadmap is authoritative.
- **Safety:** docs/workflow only. No live action execution, no action buttons,
  no autonomous loop, no shell gateway, no external sends. Phase 6 remains
  design-only. AI OS stays read-only / advisory. One docs commit; **not
  pushed**.
- **Next step:** Parth reviews the Phase 6 design — answers the §13 open
  decisions and records a verdict in
  [[AI-OS Phase 6 - Action-Layer Safety Model Design]]. The action layer stays
  blocked until then.
