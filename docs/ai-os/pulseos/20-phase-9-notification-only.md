# PulseOS Phase 9 — Notification-Only Readiness Layer

Phase 9 lets PulseOS **describe** a workflow checkpoint as a short, outbound-
shaped notification summary — and stops exactly there. It is
**notification-only and send-disabled**: PulseOS can render the message it
*would* send, on a mock channel, in a dry run. It cannot transmit anything, and
it has no inbound path.

- **Builds on:** Phase 1 (rails + event feed) + Phase 3 (`pulse-emit`) +
  Phase 8 (the read-only Observer panels).
- **Approval of record:** the Codex CLI Phase 9–12 review
  (`codex-review-phases-9-12.md`) — *"Phase 9 notification-only readiness layer
  is SAFE NOW (local/mock/read-only)."* Parth authorised the safe slice for
  this session; live outbound send stays Parth-gated.
- **Status:** **Phase 9 readiness layer COMPLETE — 2026-05-18.** Slices 1–3
  implemented, tested, committed.
- **Date:** 2026-05-18.

## 1. What Phase 9 is — and is not

| Phase 9 **is** | Phase 9 is **not** |
|----------------|--------------------|
| a *description* of a checkpoint as a notification summary | a real phone / iMessage send |
| a **mock** notifier with a `dryRun` surface only | a notifier with a `send` method |
| outbound-*shaped* — title, body, priority | inbound — there is no reply field, no command field, no parser |
| a read-only Observer panel + a dry-run CLI | an action button or a test-send control |
| a separate `NotificationRecord` type | a change to `PulseEvent` |

Real outbound send is **Parth-gated** and needs a **fresh Codex review** — see
the readiness gates in §5 and the Phase 9–12 roadmap
(`19-phases-9-12-roadmap.md`).

## 2. The notification model — a separate record type

Codex ran GitNexus `impact` on `PulseEvent` during the Phase 9–12 review:
changing it is **HIGH risk** — 19 direct importers, 23 impacted files. So the
notification model is a **new, separate local type**, `NotificationRecord`
(`lib/pulse/notify.ts`). It does **not** touch `PulseEvent`, the event union,
the validator, or the emitter's event contract.

A `NotificationRecord` describes one checkpoint: `id`, `kind`, `taskId`,
`sourceEventId` (provenance), `ts`, `title`, `body`, `priority`, and
`channel`. The `channel` type is the literal `"mock"` — the type system
permits no other value. There is **no** `command`, `reply`, `recipient`,
`action`, or secret field — a notification describes; it never instructs,
receives, or authorises.

## 3. The five checkpoints — the anti-spam rule

`checkpointKind(event)` maps a `PulseEvent` to one of five notification kinds,
or `null`. Only these five notify (`07-phone-reporting.md`):

| Kind | Event(s) | Priority |
|------|----------|----------|
| `task-start` | `task.created` | normal |
| `checkpoint` | `codex.plan.ready`, `test.passed` | normal |
| `blocked` | `test.failed`, HIGH/CRITICAL `gitnexus.analysis` | attention |
| `approval-required` | `human.approval.required` | attention |
| `completion` | `task.completed` | normal |

Every other event type — `agent.message`, `file.touched`, `agent.started`,
`agent.handoff`, `phone.report.sent`, `memory.updated`, `test.started`,
`claude.execution.started`, and a non-HIGH `gitnexus.analysis` — returns
`null` and produces **no** notification. `deriveNotifications(events)` is pure:
it filters the log to checkpoints, shapes one bounded record each, newest-first.

## 4. The mock notifier — "cannot send" is structural

`mockNotifier` implements the `Notifier` interface. The interface defines
**only** `dryRun(record) → NotificationDelivery`; there is **no `send` method**
anywhere in the module. `dryRun` returns a `NotificationDelivery` whose
`transmitted` field is the literal type `false` — "this was actually sent" is
unrepresentable in Phase 9. The notifier holds no network code, no OpenClaw
client, and no secrets: it *cannot* send because there is nothing to send with,
not because a flag is off.

## 5. The readiness panel — honest, deliberately not ready

`components/observer/notification-readiness.tsx` renders below the advisory
feed. It shows three honest facts:

1. **notification-only** — channel `mock`, send off, inbound none;
2. the **gates** that must *all* clear before a real outbound send is even
   considered — every one unmet *by design*: Parth approval, a fresh Codex
   review, and the five OpenClaw/iMessage setup items from `07-phone-reporting.md`;
3. a **dry-run preview** — the notification summaries PulseOS *would* send for
   the checkpoints in the current event log, each tagged `dry-run`.

`NOTIFICATION_READINESS` is a static constant — Phase 9 has no probe that could
flip a gate to `met` and no code path that acts on it. The panel has no send
button and no test-send control; it reads the existing `/api/observer` payload
(no new route, no write path). `Observer` computes `deriveNotifications(events)`
internally — its prop signature is unchanged, so `ObserverPage` is unaffected
(GitNexus impact: LOW, 1 direct caller).

## 6. The dry-run CLI

`scripts/pulse-notify.mjs` (`npm run notify`) reads the local event log (or the
fixture), derives the notifications, and **prints** the summaries PulseOS
*would* send under a `DRY RUN — NOTHING IS SENT` banner. It sends nothing,
receives nothing, spawns nothing, and writes nothing — it only reads and
prints. Its checkpoint logic **mirrors** `lib/pulse/notify.ts`; the parity test
(`pulse-notify.test.ts`) runs both over the fixture and fails CI on drift — the
same discipline `pulse-emit.mjs` uses against `schema.ts`.

## 7. Safety invariants (binding — all hold)

1. **No real send.** The only channel is `mock`; the notifier has no `send`
   method; `transmitted` is the literal `false`.
2. **No inbound.** No reply field, no command field, no parser. The
   `validateNotificationRecord` guard rejects any inbound/imperative/secret key
   (`FORBIDDEN_NOTIFICATION_KEYS`).
3. **No `PulseEvent` change.** `NotificationRecord` is a separate type; the
   event schema, validator, and emitter are untouched.
4. **No new write path, no new route.** The panel reads the existing
   read-only `/api/observer`; the CLI only reads.
5. **No daemon, watcher, scheduler, WebSocket, or autonomous loop.**
6. `deriveNotifications`, `checkpointKind`, `mockNotifier.dryRun` are **pure**.

## 8. Slices

1. **Notification model — DONE.** `lib/pulse/notify.ts`: `NotificationRecord`,
   `checkpointKind`, `deriveNotifications`, `formatNotificationLine`,
   `mockNotifier`, `NOTIFICATION_READINESS`, `validateNotificationRecord`;
   `lib/pulse/notify.test.ts` (+17 tests).
2. **Dry-run CLI — DONE.** `scripts/pulse-notify.mjs` + `npm run notify`;
   `scripts/pulse-notify.test.ts` (+7 tests, incl. mjs↔ts parity).
3. **Readiness panel — DONE.** `components/observer/notification-readiness.tsx`
   wired into `Observer`.
4. **Docs — DONE.** This document.

## 9. Tests / build

`npm test` — **106 passing** (was 82; +24 — 17 for the notification model, 7
for the CLI + parity). `npm run build` — clean. The dry-run CLI was verified
manually: `npm run notify` printed the checkpoint notification from the local
log under the `DRY RUN` banner and sent nothing.

## 10. STOP — Phase 9 is the boundary

The Phase 9 notification-only readiness layer is **complete**. PulseOS can now
*describe* a notification — it still cannot *send* one, *receive* a command, or
*act*.

**The next phases are gated and not started.** Phase 10 (approval capture)
beyond display, Phase 11 (controlled action-layer design), and Phase 12 (safe
action execution prototype) are specified docs-only in
`21-phase-10-12-boundaries.md`. Each needs a fresh Parth decision and a fresh
Codex review. A **real outbound send** — wiring the mock notifier to OpenClaw /
iMessage — is itself Parth-gated and is *not* part of Phase 9.
