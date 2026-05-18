# PulseOS — Next-Session Roadmap & Handoff

The handoff for the session that continues PulseOS after Phase 3. It turns the
Codex remaining-roadmap review (`codex-review-remaining-roadmap.md`) into a
step-by-step runbook. **Read that Codex review and `01`–`12` first.**

- **Date:** 2026-05-18
- **Author:** Claude (operator), from the real Codex CLI plan (`gpt-5.5`).
- **Paste-ready session prompt:** `next-session-master-prompt.md`.

> ⚠️ **Phase-numbering:** Codex numbers the PulseOS *build* phases 1–13+.
> Codex's **"Phase 6: Protocol Hardening"** is a safe read-only slice — it is
> **not** the action layer. The dangerous **action layer** (`CLAUDE.md`
> "Phase 6") = Codex's **PulseOS Phase 11–12**. Don't conflate them.

---

## 1. Current completed state

PulseOS **Phases 1–3 are complete** (2026-05-18), all on `main`, all reviewed by
the real Codex CLI.

| Phase | Delivered |
|-------|-----------|
| **1 — Observer** | Read-only `/observer` route: node graph, live event feed, strand checklist, detail panel, rail audit. Fixture data. |
| **2 — Real read-only data** | `PulseObserverSource` + `GET /api/observer`; real one-shot tool **liveness**; an infrastructure-**signals** strip. |
| **3 — Workflow event emitter** | `pulse-emit` appends real events to a local git-ignored log; the Observer ingests it; a signed telemetry-exception governance record; an emission protocol. |

- **Pipeline (works end-to-end):** `pulse-emit → tools/dashboard/pulseos/.pulseos/events.jsonl → GET /api/observer → /observer`.
- **Proof event:** `evt-2026-05-18T04:29:21Z-1` (`task.completed`) — emitted, ingested, rendered. Verified.
- **Tests/build:** 51 unit tests pass (validate 19 · derive 20 · pulse-emit 12); `next build` clean. *(Re-verified 2026-05-18.)*
- **Posture:** read-only / advisory. No action buttons, no shell, no `fs.watch`, no WebSockets, no daemons, no autonomous loops, no phone/iMessage, no action gateway.
- **Obsidian:** `PulseOS — AI OS Orchestration Layer` note + install-log entry recorded in the vault.

⚠️ **GitNexus index is 11 commits behind HEAD** (flagged by Codex). The next
session **must run `npx gitnexus analyze` before editing anything.**

## 2. Remaining phases

Codex's remaining PulseOS build phases (full detail in
`codex-review-remaining-roadmap.md`):

| # | Phase | Gate |
|---|-------|------|
| **4** | Session Ledger / Current Run View — group events by `task_id`, current state, last event, rail, strand progress, missing checkpoints | ✅ Safe now |
| **5** | Obsidian Memory Links / Logging Discipline — show note links, memory-update status, manual logging checklist | ✅ Safe now (read-only / operator-applied) |
| **6** | Protocol Hardening — tighten event validation, invalid-log tests, emission-cadence docs, "events ≠ commands" guard tests | ✅ Safe now |
| **7** | Read-Only Tool Inventory Expansion — one-shot signals for GitNexus, RuFlo, Octogent, OpenClaw, Ollama, Codex, Claude | ✅ Mostly safe now (no subprocess/watcher/daemon) |
| **8** | Research / Local-LLM Advisory Visibility — display `research` + `local-llm` rail events *if manually emitted* (no provider calls) | ✅ Safe now (manual events only) |
| **9** | Phone Notification-Only Pilot | 🔶 **Separate Parth approval** |
| **10** | Approval Queue Display | 🔶 Display-only safe; capture needs Parth approval |
| **11** | Phase-6 Control-Plane Review (design only) | 🔴 **Parth approval** |
| **12** | Phase-6 Implementation — Action Gateway, audit log, scope tokens, kill switch | 🔴 **Phase-6 sign-off** |
| **13+** | Governed Actions / Orchestration / Autonomy | 🔴 **Phase-6 sign-off** |

## 3. Recommended order

**`4 → 5 → 6 → 7 → 8`** — implement these in order; they add observability with
zero control surface. **Then STOP.** Phase 9 needs a fresh Parth decision;
Phase 10 stays display-only; Phases 11+ stay blocked until Parth opens the
action layer.

**Minimal next milestone:** Phase 4 — `/observer` can answer "what is the
current PulseOS run doing?" from `.pulseos/events.jsonl` + fixtures, with no new
write path.

## 4. What Codex must review

- **Already reviewed & approved:** the Phases 4–8 roadmap
  (`codex-review-remaining-roadmap.md`) — this is the approval of record for
  Phases 4–8. No fresh per-slice Codex review is needed for 4–8 while each
  slice stays in the safe envelope.
- **Codex MUST do a fresh review before:**
  - **Phase 9** — a written phone notification-only plan.
  - **Phase 10** beyond pure display (any approval *capture*).
  - **Phase 11** — the Phase-6 control-plane design.
  - **Phase 12** — the action-layer implementation plan.
  - any slice that **deviates** from the Codex roadmap, adds a new capability,
    or hits **HIGH/CRITICAL** GitNexus impact risk.

## 5. What Claude may implement automatically

Claude **may run Phases 4 → 5 → 6 → 7 → 8 across multiple slices without
re-prompting Parth each time**, but ONLY while every condition holds:

- Codex already approved the slice (it did — Phases 4–8 in the roadmap review).
- **No new dangerous capability** is added.
- **No action button, daemon, watcher, WebSocket, `fs.watch`, scheduler,
  remote control, or autonomous loop** is added.
- **No new write path** — read-only / GET only; `pulse-emit` stays the only
  writer and stays manual.
- `npm test` and `npm run build` pass for the slice.
- **Each slice is committed separately** (one slice = one commit).
- GitNexus `detect_changes` is run before each commit; HIGH/CRITICAL → stop.
- Obsidian is updated after the phase.

## 6. What must stop for Parth approval

Claude **MUST stop and ask Parth** before any of:

- **Phase 9** — phone / iMessage notification (external IO).
- **Phase 10** approval *capture* (storing approval decisions).
- **Phase 11/12** — the Phase-6 action layer (control-plane design or build).
- Any **action button** / dashboard control that triggers a command.
- Any **WebSocket / live daemon / watcher / scheduler** — especially if it can
  trigger actions.
- Any **autonomous agent loop** or self-triggering strand.
- Any **destructive git / file / shell** operation.
- **Pushing to GitHub.**
- **Installing unknown external packages.**
- **Exposing local services publicly.**
- Anything that makes an emitted event *cause* work, approval, a tool call, a
  notification, another event, or an agent behaviour change (the telemetry
  exception's bright line — `12-emission-protocol.md`).

## 7. Exact command to start the dashboard

```bash
cd tools/dashboard/pulseos
npm run dev
```

Then open <http://localhost:4317/observer>.

## 8. Exact command to emit a manual event

From `tools/dashboard/pulseos/`:

```bash
npm run emit -- '{"id":"evt-2026-05-18T12:00:00Z-1","seq":0,"ts":"2026-05-18T12:00:00Z","type":"task.created","task_id":"task-pulseos-phase4","rail":"claude","summary":"Phase 4 session-ledger work started","severity":"info","payload":{"phase":"4","project":"ai-os"}}'
```

Equivalent: `node scripts/pulse-emit.mjs '<event-json>'`. `pulse-emit` validates
the event, then appends one line to the local, git-ignored, bounded log
`.pulseos/events.jsonl`. Event rules — 15 types, 9 rails, scalar non-imperative
payloads — are in `12-emission-protocol.md`.

## 9. Exact command to run tests / build

From `tools/dashboard/pulseos/`:

```bash
npm test          # vitest run — expect 51 passing (baseline)
npm run build     # next build — expect clean
```

## 10. Unpushed commits

5 commits on `main` are **not pushed** (oldest → newest):

```
29568bd  docs(pulseos): plan phase 3 workflow event emitter — codex-reviewed
9f1d3e3  feat(pulseos): phase 3 slice 1 — pulse-emit workflow event emitter
713bf86  feat(pulseos): phase 3 slice 2 — observer event ingestion
5d39916  docs(pulseos): phase 3 slice 3 — emission protocol and proof event
ece9ae2  docs(pulseos): record PulseOS design + Phases 1-3 in the Obsidian vault
```

The roadmap/handoff docs created in this planning session
(`13-next-session-roadmap.md`, `codex-review-remaining-roadmap.md`,
`next-session-master-prompt.md`, Obsidian drafts) are **uncommitted working-tree
changes** — commit them with the next slice or on request. **Pushing is
Parth-gated** (§6).

---

## Next-session start sequence

1. Read `AGENTS.md`, `CLAUDE.md`, `docs/ai-os/pulseos/10`–`13`, and
   `codex-review-remaining-roadmap.md`.
2. `git status --short` — record starting state.
3. `npx gitnexus analyze` — **mandatory**, index is 11 commits behind.
4. Inspect `tools/dashboard/pulseos/lib/pulse/{derive,schema,validate,ui}.ts`
   and `app/observer/`.
5. Implement **Phase 4** as slices (derivation + tests → read-only panel →
   docs → verify), committing each slice. Run `gitnexus_impact` before editing
   any symbol; `gitnexus_detect_changes` before each commit.
6. `npm test` + `npm run build` per slice.
7. Update Obsidian after the phase; emit a manual `memory.updated` event.
8. Continue `5 → 6 → 7 → 8` under the same discipline. **Stop at Phase 9.**
