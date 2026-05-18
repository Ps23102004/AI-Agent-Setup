# PulseOS — Codex CLI Review: Remaining Roadmap

A real Codex CLI planning + review pass over the **full remaining PulseOS
roadmap** (everything after Phase 3), with Codex acting as Tier-1 planner /
manager / reviewer. **Not simulated.**

- **Command:** `codex -m gpt-5.5 -c model_reasoning_effort=high -c sandbox_mode="read-only" exec`
- **Codex:** `OpenAI Codex v0.130.0`, model `gpt-5.5`, reasoning effort high,
  read-only sandbox, approval `never`, exit 0.
- **Session id:** `019e3963-417c-7de2-b1bb-1429359ec27c`
- **Date:** 2026-05-18
- **Prompt:** the Tier-1 planner prompt — remaining-phase list, best order, which
  phases are safe now, which need Parth approval, which need Phase-6 approval,
  minimal next milestone, stopping points, test/build/GitNexus/Obsidian
  requirements, risk assessment, exact next-session Claude plan.

## ⚠️ Phase-numbering disambiguation — read this first

Codex numbered the **PulseOS build phases** sequentially: the work done so far
is Phases 1–3, the remaining work is **Phases 4–13+**. This collides with the
**AI-OS roadmap's "Phase 6"**, which is the dangerous **Action-Layer Safety
Model** (`CLAUDE.md`, `docs/ai-os/all-phase-roadmap.md`).

- Codex's **"PulseOS Phase 6: Protocol Hardening"** is a *safe, read-only,
  near-term slice*. It is **NOT** the action layer.
- The dangerous **action layer** — what `CLAUDE.md` and the master roadmap call
  **Phase 6** — corresponds to Codex's **PulseOS Phase 11 (control-plane design
  review)** and **PulseOS Phase 12 (implementation)**. Those stay **blocked**
  until Parth signs.

Wherever this doc says "the action layer is blocked", that means Codex PulseOS
Phase 11/12+ — never Codex PulseOS Phase 6.

## Codex verdict (summary)

Codex confirmed PulseOS **Phases 4–8 are safe to implement now**, in order, as
read-only / advisory observability slices, using the existing per-slice
discipline (plan → GitNexus impact → implement → test/build → detect-changes →
commit → Obsidian log). **Phase 9 (phone notification-only)** needs a fresh,
separate Parth approval. **Phase 10** is display-only. **Phases 11+** are the
human-gated action layer and stay blocked. Codex also flagged that the
**GitNexus index is 11 commits behind HEAD** — the next writable session must
run `npx gitnexus analyze` before editing anything.

---

## Codex output (verbatim)

**Grounded Read**

I read the PulseOS docs `01` through `12`, the Codex review notes, the Phase 6
action-layer design in repo + Obsidian, and the active workflow index. GitNexus
reported the index is 11 commits behind HEAD. I attempted `npx gitnexus
analyze`, but this session is read-only, so it failed on `.gitnexus/` writes.
Treat GitNexus refresh as mandatory at the start of Claude's writable session.

**Remaining Phase List**

1. **Phase 4: Session Ledger / Current Run View**
   Safe now. Make `/observer` better for real use: group runtime events by
   `task_id`, show current task state, last event, current rail, strand
   progress, event source, and missing expected checkpoints. Read-only only.

2. **Phase 5: Obsidian Memory Links / Logging Discipline**
   Safe now if read-only or operator-applied. Show note links, expected
   memory-update status, and manual logging checklist. No automatic vault
   writes.

3. **Phase 6: Protocol Hardening**
   Safe now. Tighten event validation, test invalid local logs, document
   accepted emission cadence, add guard tests proving events never become
   commands.

4. **Phase 7: Read-Only Tool Inventory Expansion**
   Mostly safe now. Add or refine one-shot signals for GitNexus, RuFlo,
   OctaAgent/Octogent, OpenClaw, Ollama, Codex, Claude. No subprocess execution
   from PulseOS, no watchers, no daemons.

5. **Phase 8: Research / Local LLM Advisory Visibility**
   Safe only as observed/manual events. PulseOS may display `research` and
   `local-llm` rail events if manually emitted. PulseOS must not call
   Gemini/Grok/Ollama as part of this phase.

6. **Phase 9: Phone Notification-Only Pilot**
   Requires separate Parth approval. Notification-only can be considered, but
   real outbound iMessage is external IO. No reply-to-execute, no remote
   commands, no approval-as-authority.

7. **Phase 10: Approval Queue Display**
   Display-only is safe. Capturing approval decisions into state/logs requires
   separate Parth approval. Any approval that releases work is Phase 6-gated.

8. **Phase 11: Phase 6 Control Plane Review**
   Requires Parth approval. This is design review only: answer Phase 6 open
   decisions, choose approval console, identity, audit retention, kill-switch
   semantics, first allowed action class.

9. **Phase 12: Phase 6 Implementation**
   Requires Phase 6 approval. Build Action Gateway, audit log, scope tokens,
   dry-run, rollback checks, kill switch. Do not start now.

10. **Phase 13+: Governed Actions / Orchestration / Autonomy**
    Requires Phase 6 approval. Includes action buttons, shell, repo-write
    through UI, RuFlo execution, OctaAgent sessions, OpenClaw outbound/reply
    handling, scheduled/autonomous loops.

**Best Order**

Do `4 → 5 → 6 → 7 → 8` first. These increase observability without adding
control. Then consider `9` notification-only with a fresh Parth decision. Keep
`10` display-only unless explicitly approved. Do not enter `11+` until Parth
wants the action layer.

**Safe To Implement Now**

Safe now: Phase 4, Phase 5 read-only/operator-applied parts, Phase 6 protocol
hardening, Phase 7 read-only one-shot signals, Phase 8 manual/advisory
visibility.

Not safe now: live phone send, approval capture, any dashboard write path,
`fs.watch`, WebSockets, daemons, scheduler, action buttons, PTY, shell, agent
spawning, remote phone commands.

**Minimal Next Working Milestone**

Implement **Phase 4: Session Ledger / Current Run View**.

Acceptance target: `/observer` can answer "what is the current PulseOS run
doing?" from `.pulseos/events.jsonl` plus fixtures, without any new write path.

**Recommended Stopping Points**

Stop and commit after each slice:

1. Pure derivation function + tests.
2. Read-only UI panel wired to existing `/api/observer`.
3. Docs update for Phase 4.
4. Build/test/GitNexus detect-changes/Obsidian log.

Hard stop if the implementation wants a `POST`, watcher, background loop, phone
send, approval button, shell call, or event consumer that triggers anything.

**Test / Build Requirements**

For every PulseOS code slice:

```bash
cd tools/dashboard/pulseos
npm test
npm run build
```

If UI changes: run the dev server on `:4317`, open `/observer`, verify no
console errors, and capture a screenshot. Add focused Vitest coverage for new
derivation logic. Keep the current 51-test baseline green or explain any
intentional change.

**GitNexus Requirements**

Claude's next session must start with:

```bash
npx gitnexus analyze
```

Then, before editing any function/class/method, run upstream impact on the
exact symbol and report direct callers, affected processes, and risk. If
HIGH/CRITICAL, stop for Parth approval before editing. Before commit, run:

```text
gitnexus_detect_changes(scope: "all")
```

If changing API handlers, use `api_impact` first.

**Obsidian Logging Requirements**

No automatic vault writes. Claude should draft or apply a concise memory update
only as an explicit Memory rail step. Log: date, phase, files changed, tests
run, GitNexus result, risk, decisions, and next stop point. After the memory
update, emit a manual `memory.updated` event with `pulse-emit`; do not put
private note contents in the event.

**Risk Assessment**

Low: read-only UI, pure derivation, docs, tests, manual event display.
Medium: additional live status probes, because they can leak local state if
exposed poorly.
High: live phone sends, approval capture, OpenClaw/iMessage wiring, provider
calls from PulseOS.
Critical: action buttons, shell, PTY, autonomous loops, reply-to-execute,
scheduled dispatch.

**Exact Claude Plan For Next Session**

1. Read `AGENTS.md`, `docs/ai-os/pulseos/10-12`, and this plan.
2. Run `git status --short`.
3. Run `npx gitnexus analyze`; do not edit until fresh.
4. Inspect `tools/dashboard/pulseos/lib/pulse/derive.ts`, `schema.ts`,
   `app/observer/page.tsx`, and observer components.
5. Run GitNexus impact for any symbol to be edited.
6. Implement Phase 4 only: pure `deriveSessionLedger` or equivalent, tests, and
   a read-only Observer panel.
7. Do not add routes except GET/read-only if absolutely necessary; prefer
   existing `/api/observer`.
8. Do not add buttons beyond filter/select/expand controls.
9. Run `npm test` and `npm run build`.
10. Run GitNexus detect-changes.
11. Update PulseOS docs/Obsidian log if approved by the task scope.
12. Commit one incremental slice only.

---

## How this review is used

This Codex plan is the **approval of record** for PulseOS Phases 4–8. The next
session does not need a fresh per-slice Codex review for Phases 4–8 — this
review covers them — provided each slice stays inside the safe envelope above
(no new write path, no daemon/watcher, no action surface). A fresh Codex review
**is** required before Phase 9, before any approval-capture (Phase 10 beyond
display), before Phase 11 (control-plane design), and before Phase 12 (the
action layer).

The next-session handoff translates this plan into a step-by-step runbook:
`13-next-session-roadmap.md`. The paste-ready session prompt is
`next-session-master-prompt.md`.
