# PulseOS — Phase 1–12 Stable Checkpoint

A release-style checkpoint of PulseOS after **Phases 1–12**. It records what
the system *is*, what it *can* and *cannot* do, the commits that built it, the
known risks, and how to demo or roll back. Use it as the single grounding doc
for any future PulseOS session.

- **Date:** 2026-05-18
- **State:** Phases 1–12 complete · 154 tests passing · `next build` clean
- **Branch:** `main` — 26 commits ahead of `origin/main`, **unpushed**
- **HEAD at checkpoint:** `719398a` (`feat(pulseos): add phase 12 safe action prototype`)
- **Posture:** read-only / advisory observatory + a bounded, human-gated,
  no-op-only safe action prototype. No real send, no inbound, no shell.

---

## 1. Architecture summary

PulseOS is the **observability + (prototype) control** layer of the AI OS. It
is a Next.js dashboard at `tools/dashboard/pulseos` (`:4317/observer`).

```
                 ┌─────────────────── PulseOS Observer (read-only UI) ───────────────────┐
                 │ node graph · event feed · session ledger · memory links · signals     │
                 │ advisory feed · notification readiness · approval queue · action      │
                 │ results · strand checklist · rail audit · detail panel                │
                 └───────────────▲───────────────────────────────────────────────────────┘
                                 │  GET /api/observer  (read-only; force-dynamic)
                 ┌───────────────┴─── lib/server/observer-source.ts ────────────────┐
                 │ folds fixtures + the local git-ignored .pulseos/ logs            │
                 └──▲──────────────▲───────────────▲──────────────────▲─────────────┘
       events.jsonl │  approval-   │  action-      │  one-shot         │
                    │  ledger.jsonl│  results.jsonl│  liveness/signals │
        ┌───────────┴──┐ ┌─────────┴───┐ ┌─────────┴────┐  (read-only probes)
        │ pulse-emit   │ │pulse-approval│ │ pulse-action │   ← MANUAL operator CLIs;
        │ (events)     │ │ (approvals)  │ │ (actions)    │     the ONLY writers
        └──────────────┘ └─────────────┘ └──────────────┘
```

**Invariants that hold across all 12 phases:**

- The dashboard is **read-only** — `GET /api/observer` only; no `POST`/`PUT`/
  `DELETE` route exists; no panel has an action button.
- The **only writers** are three manual CLIs, each path-bounded to the
  git-ignored `.pulseos/` directory. PulseOS itself never writes.
- **Events describe facts, never instruct** — `FORBIDDEN_PAYLOAD_KEYS` is
  enforced emit-side *and* reader-side.
- The `PulseEvent` 15-type schema is **unchanged** since Phase 3. Notifications,
  approvals, and actions are **separate local record types** — Codex/GitNexus
  flagged changing `PulseEvent` as HIGH risk (19 importers, 23 files).
- No daemon, watcher, scheduler, WebSocket, autonomous loop, subprocess, shell,
  network send, or public exposure anywhere.

## 2. Completed phases

| # | Phase | Delivered |
|---|-------|-----------|
| 1 | Observer prototype | Read-only `/observer` — node graph, event feed, strand checklist, detail panel, rail audit. Fixture data. |
| 2 | Real read-only data | `PulseObserverSource` + `GET /api/observer`; one-shot tool liveness; infrastructure signals strip. |
| 3 | Workflow event emitter | `pulse-emit` appends to the local git-ignored `.pulseos/events.jsonl`; Observer ingests it; signed emission protocol. |
| 4 | Session ledger | `deriveSessionLedger` — events grouped by `task_id`: state, last event, rail, strand progress, missing checkpoints. |
| 5 | Memory links | `deriveMemoryLinks` — each run's Obsidian note + memory-update status; logging-discipline checklist. |
| 6 | Protocol hardening | Reader-side payload guard; "events ≠ commands" guard suite; emission-cadence docs. |
| 7 | Tool inventory | Read-only one-shot Octogent tool-inventory signal (`interpretOctogentSignal`). |
| 8 | Advisory visibility | `research` / `local-llm` rail events shown as advisory-only — no provider calls. |
| 9 | Notification-only | `NotificationRecord` (separate type); mock notifier (`dryRun` only, no `send`); `pulse-notify` dry-run CLI; readiness panel. |
| 10 | Approval capture | `ApprovalIntent` (separate type); append-only `.pulseos/approval-ledger.jsonl`; `pulse-approval` CLI; read-only queue panel. |
| 11 | Action gateway design | `ActionRequest`/`ActionResult`; `ACTION_REGISTRY` — fixed allowlist of 3 no-op demo actions; `isAllowedAction`; design spec. |
| 12 | Safe execution prototype | `runAction` — pure 4-gate executor; `pulse-action` CLI; `.pulseos/action-results.jsonl`; read-only results panel. |

## 3. Commits (26 unpushed, on `main`)

Phase 3 → Phase 12, oldest → newest:

```
29568bd docs(pulseos): plan phase 3 workflow event emitter — codex-reviewed
9f1d3e3 feat(pulseos): phase 3 slice 1 — pulse-emit workflow event emitter
713bf86 feat(pulseos): phase 3 slice 2 — observer event ingestion
5d39916 docs(pulseos): phase 3 slice 3 — emission protocol and proof event
ece9ae2 docs(pulseos): record PulseOS design + Phases 1-3 in the Obsidian vault
94add13 docs(pulseos): add remaining roadmap codex review and next-session handoff
1e77323 feat(pulseos): phase 4 slice 1 — session-ledger derivation
b3b9d44 feat(pulseos): phase 4 slice 2 — session-ledger Observer panel
8eb5668 docs(pulseos): phase 4 slice 3 — session-ledger documentation
61e5cd2 feat(pulseos): phase 5 slice 1 — memory-link derivation
a8939eb feat(pulseos): phase 5 slice 2 — memory-links Observer panel
2cf483a docs(pulseos): phase 5 slice 3 — memory-links documentation
3ba745b feat(pulseos): phase 6 slice 1 — reader-side payload hardening
9106783 test(pulseos): phase 6 slice 2 — events-never-become-commands guard suite
92b7c7b docs(pulseos): phase 6 slice 3 — protocol-hardening documentation
7f78734 feat(pulseos): phase 7 slice 1 — Octogent tool-inventory signal
b654332 docs(pulseos): phase 7 slice 2 — tool-inventory documentation
adbca34 feat(pulseos): phase 8 slice 1 — advisory-event derivation
49b9992 feat(pulseos): phase 8 slice 2 — advisory-feed Observer panel
dc4fbe2 docs(pulseos): phase 8 slice 3 — advisory-visibility documentation
c0e2cea docs(pulseos): plan phases 9-12 with codex review
3601957 feat(pulseos): add phase 9 notification-only readiness layer
9f92b48 docs(pulseos): specify approval capture and controlled action boundaries
d44b22a feat(pulseos): add phase 10 approval capture ledger
cff70c6 docs(pulseos): define controlled action gateway boundaries
719398a feat(pulseos): add phase 12 safe action prototype
```

Every phase was reviewed by the real Codex CLI before implementation
(`codex-review*.md`).

## 4. Current capabilities

PulseOS today **can**:

- **Observe** — render the node graph, event feed, session ledger, memory
  links, infrastructure signals, advisory feed, strand progress, rail audit
  from fixtures + the local `.pulseos/` logs.
- **Ingest manual telemetry** — `pulse-emit` appends schema-valid, non-imperative
  events to `.pulseos/events.jsonl`.
- **Describe a notification** — derive the 5 workflow checkpoints into
  `NotificationRecord`s; `pulse-notify` prints the dry-run summaries PulseOS
  *would* send. **It sends nothing.**
- **Capture an approval intent** — `pulse-approval` records pending/approved/
  rejected/expired decisions to the append-only `.pulseos/approval-ledger.jsonl`.
  **An approval releases no work.**
- **Run a safe demo action** — `pulse-action` runs one of three no-op demo
  actions (`emit_event` dry-run-validate, `dry_run_notification_preview`,
  `record_mock_decision`) **only** behind an `approved` `ApprovalIntent`,
  recording the outcome to `.pulseos/action-results.jsonl`.

Every result is **displayed** on `/observer`. The dashboard runs nothing.

## 5. Blocked capabilities (Parth-gated — need a fresh Codex review)

PulseOS today **cannot**, and must not gain without an explicit Parth decision:

- real outbound phone / iMessage / OpenClaw send;
- any inbound channel — phone reply, remote command, reply-to-execute;
- any action beyond the 3 no-op demo actions; any non-no-op (real-side-effect) action;
- a real action gateway — runtime identity, runtime kill switch, scope tokens
  as runtime artefacts;
- arbitrary shell / `exec` / `spawn` / PTY; git write/push; browser automation;
- any dashboard button that runs a command; any `POST`/`PUT`/`DELETE` route;
- any daemon, watcher, scheduler, WebSocket-trigger, or autonomous loop;
- any change to the `PulseEvent` 15-type schema;
- public exposure of any service; pushing to GitHub.

These are the AI-OS **Phase-6 Action-Layer Safety Model** — blocked by design.

## 6. Known risks

| Risk | Severity | Mitigation in place |
|------|----------|---------------------|
| GitNexus `detect_changes` reports **HIGH aggregate risk** for Observer-panel additions | Low (false positive) | The Observer is a hot path; many symbols touch it. Per-symbol impact is LOW and every change is additive. Build + 154 tests are the real gate. Documented in the Phase 10 & 12 commit messages. |
| CLI `.mjs` logic mirrors `.ts` logic (emit/notify/approval/action) | Low | Each pair has a **parity test** that fails CI on drift. |
| `.pulseos/` logs are hand-editable plain files | Low | Reader-side validation rejects malformed/imperative lines; `resolveEventLog` falls back to fixtures; the guard suite proves a command-bearing log yields zero valid events. |
| An approved `ApprovalIntent` could be *misread* as authority to act | Low | Phase 10/12 separate capture from release; `runAction` is the only consumer and it executes only no-op demo actions. The approval panel banner states this explicitly. |
| `emit_event` demo action name implies a write | Low | Implemented as **dry-run-validate-only** — it appends nothing (Codex correction applied). `pulse-emit` stays the only event-log writer. |
| 26 commits unpushed; `origin/main` far behind | Informational | Intentional — pushing is Parth-gated. Local history is intact and bisectable. |

No HIGH/CRITICAL *behavioural* risk is open. The action surface is allowlist-only,
human-gated, and no-op-only.

## 7. How to demo locally

From `tools/dashboard/pulseos/`:

```bash
# Tests + build
npm test        # → 154 passing
npm run build   # → clean

# Dashboard
npm run dev     # → http://localhost:4317/observer

# Emit a telemetry event (Phase 3)
npm run emit -- '{"id":"evt-2026-05-18T12:00:00Z-1","seq":0,"ts":"2026-05-18T12:00:00Z","type":"task.created","task_id":"t-demo","rail":"claude","summary":"demo","severity":"info","payload":{}}'

# Notification dry-run (Phase 9)
npm run notify

# Approval capture (Phase 10)
npm run approval -- create --task t-demo --action emit_event --summary "demo approval" --risk low
npm run approval -- list                                       # copy the appr-… id
npm run approval -- decide --id <appr-id> --status approved --by parth

# Safe action prototype (Phase 12)
npm run action -- run --task t-demo --approval <appr-id> --action emit_event --params '{"type":"task.created"}'
npm run action -- run --task t-demo --approval bogus --action rm_rf   # → rejected (allowlist + approval gates)
npm run action -- list
```

All `.pulseos/*.jsonl` logs are git-ignored and local; nothing leaves the machine.

## 8. Rollback guidance

PulseOS is built as **one phase = one or more discrete commits**, so rollback is
clean and surgical:

- **Roll back one phase** — `git revert <sha>` for that phase's commit(s)
  (newest first). Phase 9 = `3601957`; Phase 10 = `d44b22a`; Phase 11 = `cff70c6`;
  Phase 12 = `719398a`. Each is additive, so a revert leaves earlier phases
  intact and the build green.
- **Roll back to a phase boundary** — `git reset --hard <sha>` to the last
  commit of the phase you want as the new tip (destructive to later commits;
  confirm first). Phase 8 tip = `dc4fbe2`; Phase 9 tip = `3601957`.
- **Reset runtime state only** — delete the local logs: `rm -f .pulseos/*.jsonl`.
  They are git-ignored, disposable, and non-authoritative; the Observer falls
  back to fixtures. No code change, no commit.
- **Nothing is pushed** — `origin/main` is 26 commits behind, so any local
  rollback is invisible upstream and needs no force-push.
- **Verify after any rollback** — `npm test && npm run build` from
  `tools/dashboard/pulseos/`, and `npx gitnexus analyze` to refresh the index.

## 9. Next step

PulseOS is at a **stable checkpoint**. The next move — opening the real action
layer (non-no-op actions, runtime identity/kill-switch, real phone) — is a
separate, explicit Parth decision gated by a fresh Codex review. Until then,
PulseOS stays a read-only observatory with a bounded, human-gated, no-op-only
action prototype. Pushing `main` to `origin` is Parth's call.
