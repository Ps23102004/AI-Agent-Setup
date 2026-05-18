# Workflow Rules

The binding operating rules, in brief. Full text: `CLAUDE.md`,
`.claude/CLAUDE.md`, `../governance/`. If anything conflicts, those win.

## Routing

1. User request → AI Workflow Router (`/ai-workflow`, `/workflow`) classifies
   and routes by task type.
2. Risky/complex work → **Codex plan** before execution.
3. Claude Code executes within explicit task scope.
4. **Codex review** before commit/push of risky work.
5. Obsidian log entry after major work.

## Gates (binding)

- **Codex gate** — Codex is Tier 1 planner/reviewer. Claude never simulates
  Codex; it runs the real CLI. Human sign-off is final for governance/safety.
- **GitNexus gate** — run `gitnexus_impact` before editing any function/class/
  method; `gitnexus_detect_changes()` before every commit; warn on HIGH/
  CRITICAL risk. Skip for doc-only edits.
- **Phase 6 gate** — no action-capable capability ships until the Action-Layer
  Safety Model is reviewed and signed.

## Hard safety rules

- No live action execution, no action buttons, no autonomous write loop.
- No external sends, no shell automation gateway, no background daemon.
- No destructive actions without explicit confirmation.
- No self-approval; no implementing the Phase 6 runtime.
- Ask before installing global tools. Never expose secrets.
- Helix repos read-only from the global setup; never mix `[sol]`/`[f2p]`/
  `[meta]`.
- `git status` before and after meaningful changes.

## Logging

- After major work: append to Obsidian `06 - AI Setup/04 - Installation Log.md`
  and update this `memory/` folder. Skip only trivial one-liners.
