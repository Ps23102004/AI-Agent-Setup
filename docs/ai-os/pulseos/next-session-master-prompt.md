# PulseOS — Next-Session Master Prompt

Paste the block below into a fresh Claude Code session, run from the
`AI-Agent-Setup` repo root, to continue PulseOS after Phase 3. It is built from
the real Codex CLI roadmap review (`codex-review-remaining-roadmap.md`) and the
handoff runbook (`13-next-session-roadmap.md`).

---

## ▼▼▼ COPY FROM HERE ▼▼▼

```
Continue building PulseOS — the read-only observability layer of my AI OS.
Phases 1–3 are complete; you are picking up Phase 4 onward.

READ FIRST, IN THIS ORDER (do not skip):
1. Obsidian vault — note "PulseOS — AI OS Orchestration Layer" and
   "PulseOS Next Session Roadmap" in "06 - AI Setup/".
2. Repo CLAUDE.md and AGENTS.md.
3. docs/ai-os/pulseos/13-next-session-roadmap.md   (the handoff runbook)
4. docs/ai-os/pulseos/codex-review-remaining-roadmap.md   (Codex's approved plan)
5. docs/ai-os/pulseos/10, 11, 12 (Phase 2–3 build + emission protocol).

SESSION START SEQUENCE:
- git status --short  — record starting state.
- npx gitnexus analyze  — MANDATORY: the GitNexus index is ~11 commits behind HEAD.
  Do not edit any code until the index is fresh.
- Inspect tools/dashboard/pulseos/lib/pulse/{derive,schema,validate,ui}.ts and
  app/observer/ before changing anything.

WHAT TO BUILD — Codex-approved, safe, in this order:
  Phase 4  Session Ledger / Current Run View
  Phase 5  Obsidian Memory Links / Logging Discipline
  Phase 6  Protocol Hardening
  Phase 7  Read-Only Tool Inventory Expansion
  Phase 8  Research / Local-LLM Advisory Visibility
Then STOP. (Codex's "Phase 6" here = Protocol Hardening, a SAFE read-only slice
— NOT the dangerous action layer. The action layer is Codex Phase 11/12.)

HOW TO WORK EACH PHASE:
- Break each phase into small slices. One slice = one commit.
- Before editing any function/class/method: run gitnexus_impact on that exact
  symbol, report blast radius (callers, flows, risk). HIGH/CRITICAL → STOP, ask me.
- After edits, before each commit: run gitnexus_detect_changes(scope:"all").
- Run, from tools/dashboard/pulseos/:  npm test   and   npm run build .
  Keep the 51-test baseline green; add focused vitest coverage for new logic.
- Commit each slice separately with a clear "feat(pulseos): phase N slice M …"
  or "docs(pulseos): …" message.
- After each phase: update Obsidian (PulseOS note + install-log entry: date,
  phase, files, tests, GitNexus result, risk, next stop point), then emit a
  manual memory.updated event with pulse-emit.

YOU MAY CONTINUE ACROSS PHASES 4→5→6→7→8 WITHOUT ASKING ME EACH TIME — but ONLY
while ALL of these hold:
- Codex already approved the slice (Phases 4–8 are approved in the roadmap review).
- No new dangerous capability is added.
- No action button, daemon, watcher, WebSocket, fs.watch, scheduler, remote
  control, or autonomous loop is added.
- No new write path — read-only / GET only; pulse-emit stays the only writer
  and stays manual.
- npm test and npm run build pass.
- Each slice is committed separately.
- Obsidian is updated after each phase.

STOP AND ASK ME before any of:
- Phase 9 (phone / iMessage notification) or anything sending external messages.
- Phase 10 approval capture; Phase 11/12 (the Phase-6 action layer).
- Any dashboard action button / control that triggers a command.
- Any WebSocket, live daemon, watcher, or scheduler — especially if it can
  trigger actions.
- Any autonomous agent loop or self-triggering strand.
- Any destructive git / file / shell operation.
- Pushing to GitHub.
- Installing unknown external packages.
- Exposing local services publicly.
- Anything that makes an emitted event cause work, approval, a tool call, a
  notification, another event, or an automatic agent behaviour change.

DO NOT implement Phase 6 action execution, phone command execution, dashboard
action buttons, or autonomous loops. PulseOS stays read-only / advisory.

USEFUL COMMANDS (all from tools/dashboard/pulseos/):
- Dashboard:  npm run dev   → http://localhost:4317/observer
- Emit event: npm run emit -- '<event-json>'   (schema in 12-emission-protocol.md)
- Tests/build: npm test   /   npm run build

When you finish Phase 8 (or hit a stop boundary), summarize: phases done,
commits made, tests/build status, GitNexus result, Obsidian updates, what is
still blocked, and what needs my approval next.
```

## ▲▲▲ COPY TO HERE ▲▲▲

---

## Why the prompt is shaped this way

- **Read-order first** — Obsidian (memory) → rules → handoff → Codex plan →
  build docs. The session is grounded before it touches code.
- **The "continue without asking" block** is deliberately *conditional*. It lets
  the next session clear Phases 4–8 with few prompts — but every condition is a
  tripwire that forces a stop the moment a dangerous capability appears.
- **The stop list is explicit and absolute.** Phone, action buttons, daemons,
  autonomous loops, pushing, public exposure, and the Phase-6 action layer all
  require Parth. Nothing in the prompt lets the session self-authorize them.
- **PulseOS stays read-only.** The only writer is the manual `pulse-emit`; the
  only event effect allowed is being *displayed*.

This prompt pairs with `13-next-session-roadmap.md` (the runbook) and
`codex-review-remaining-roadmap.md` (the approval of record).
