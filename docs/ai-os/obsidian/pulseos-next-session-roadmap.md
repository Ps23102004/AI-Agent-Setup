---
title: PulseOS Next Session Roadmap
type: note
created: 2026-05-18
tags: [ai-setup, pulseos, roadmap, handoff]
---

# PulseOS Next Session Roadmap

The handoff for the session that continues [[PulseOS — AI OS Orchestration Layer]]
after Phase 3. Built from a real Codex CLI roadmap review (`gpt-5.5`, high
reasoning). Full detail in the repo: `docs/ai-os/pulseos/13-next-session-roadmap.md`,
`codex-review-remaining-roadmap.md`, `next-session-master-prompt.md`.

> ⚠️ **Phase numbering.** Codex numbers the PulseOS *build* phases 1–13+. Its
> **"Phase 6 — Protocol Hardening"** is a safe read-only slice — **not** the
> action layer. The dangerous action layer ([[AI-OS Phase 6 - Action-Layer Safety Model Design]])
> = Codex's **PulseOS Phase 11–12**. Don't conflate them.

## Completed — read-only observatory (Phases 1–3)

PulseOS Phases 1–3 are complete (2026-05-18): Observer dashboard, real
liveness + infrastructure signals, the `pulse-emit` event emitter + ingestion +
emission protocol. Pipeline `pulse-emit → .pulseos/events.jsonl → /api/observer
→ /observer` works end-to-end. Proof event `evt-2026-05-18T04:29:21Z-1`. 51
tests pass; `next build` clean. Read-only / advisory throughout.

## Remaining phases (Codex)

| # | Phase | Gate |
|---|-------|------|
| 4 | Session Ledger / Current Run View | ✅ Safe now |
| 5 | Obsidian Memory Links / Logging Discipline | ✅ Safe now (read-only) |
| 6 | Protocol Hardening | ✅ Safe now |
| 7 | Read-Only Tool Inventory Expansion | ✅ Mostly safe now |
| 8 | Research / Local-LLM Advisory Visibility | ✅ Safe now (manual events) |
| 9 | Phone Notification-Only Pilot | 🔶 Separate Parth approval |
| 10 | Approval Queue Display | 🔶 Display-only safe; capture gated |
| 11 | Phase-6 Control-Plane Review (design) | 🔴 Parth approval |
| 12 | Phase-6 Implementation (Action Gateway) | 🔴 Phase-6 sign-off |
| 13+ | Governed Actions / Orchestration / Autonomy | 🔴 Phase-6 sign-off |

**Recommended order:** `4 → 5 → 6 → 7 → 8`, then **stop**. Minimal next
milestone: Phase 4 — `/observer` answers "what is the current run doing?" from
the local event log, with no new write path.

## Safe to run next vs blocked

- **Claude may auto-run Phases 4–8** across slices (Codex pre-approved them) —
  *only* while: no new dangerous capability, no action button / daemon /
  watcher / WebSocket / scheduler / autonomous loop, no new write path, tests +
  build pass, each slice committed separately, Obsidian updated.
- **Must stop for Parth:** Phase 9 (phone), approval *capture*, Phases 11–12
  (the action layer), action buttons, live daemons, autonomous loops,
  destructive git/file/shell, pushing to GitHub, installing unknown packages,
  exposing services publicly.

## Status & safety note

PulseOS remains a **read-only observatory**. No action buttons, no daemons, no
WebSockets, no `fs.watch`, no autonomous loops, no phone control. The action
layer ([[AI-OS Phase 6 - Action-Layer Safety Model Design]]) stays design-only
and **blocked** until Parth signs.

⚠️ The GitNexus index is ~11 commits behind HEAD — the next session must run
`npx gitnexus analyze` before editing code.

## Commands

- Dashboard: `cd tools/dashboard/pulseos && npm run dev` → <http://localhost:4317/observer>
- Emit event: `npm run emit -- '<event-json>'` (from `tools/dashboard/pulseos/`)
- Tests / build: `npm test` · `npm run build`

## Related

- [[PulseOS — AI OS Orchestration Layer]]
- [[00 - AI Operating System Hub]]
- [[04 - Installation Log]]
- [[AI-OS Phase 6 - Action-Layer Safety Model Design]]
- Repo: `docs/ai-os/pulseos/13-next-session-roadmap.md` ·
  `codex-review-remaining-roadmap.md` · `next-session-master-prompt.md`
