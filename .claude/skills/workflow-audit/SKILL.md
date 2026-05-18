---
name: workflow-audit
description: Protocol for auditing and cleaning the AI-OS workflow — find duplicated, outdated, unsafe, or conflicting workflow docs and route them to keep / fix / archive / deprecate. Use when reviewing the workflow itself.
---

# Workflow Audit

The AI OS accumulates workflow docs over many phases. This skill is the
protocol for keeping that set coherent — it audits the *workflow*, not code.

## Trigger

- A periodic review of `.claude/` and `docs/ai-os/`.
- After a major workflow change, to catch docs the change made stale.
- When two notes give conflicting instructions and you need to resolve which
  one is authoritative.

## Authoritative sources (an audit ranks docs against these)

1. `docs/ai-os/active-workflow-index.md` — what is live / blocked / future.
2. `CLAUDE.md` + `.claude/CLAUDE.md` — binding rules.
3. `docs/ai-os/all-phase-roadmap.md` + `governance/` — phasing + safety.
4. `docs/ai-os/agent-roster.md` — the curated agent set.

If any other doc conflicts with these, the other doc loses.

## Process

1. **Inventory** — list workflow docs in `.claude/` and `docs/ai-os/` (and the
   vault drafts under `docs/ai-os/obsidian/`).
2. **Classify** each against the authoritative sources, using the mission
   filter rule:
   - **KEEP** — accurate, safe, active. Leave it.
   - **KEEP LATER** — useful but gated by Phase 6 / a later phase. Mark the
     gate; do not implement.
   - **REJECT** — hype, unsafe, or duplicated junk. Recommend removal.
   - **ARCHIVE** — old but historically valuable. Move to or mark in
     `docs/ai-os/memory/deprecated-workflows.md`.
3. **Conflict resolution** — when two docs disagree, the authoritative source
   wins; flag the loser as ARCHIVE or REJECT.
4. **Safety pass** — flag anything describing live action execution, action
   buttons, autonomous loops, or external sends as **blocked by Phase 6**.
5. **Record** — write the verdict list; update `deprecated-workflows.md` and
   the active index. Never hard-delete on a first pass.

## Required checks

- Do not permanently delete docs in one pass — prefer ARCHIVE / mark-deprecated.
- Never silently "fix" a safety rule — governance changes need Codex critique
  + human sign-off.
- Preserve history: archived docs stay readable, just clearly marked.

## Output format

A table: `doc · verdict (keep / keep-later / reject / archive) · reason ·
action taken`. Plus a short summary of conflicts found and how they resolved.

## Safety limits

- Read + recommend; apply only ARCHIVE marks and index updates. Deletions and
  governance edits are escalated to the operator + Codex gate.
- This skill audits docs/workflow only — it never touches runtime code.
