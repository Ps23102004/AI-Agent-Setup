# PulseOS — Phase 13: Notification Transport

Phase 13 adds the **transport layer** around the Phase 9 notification-only
model. Where Phase 9 gave PulseOS a `NotificationRecord` and a mock notifier
with a `dryRun` surface, Phase 13 adds a named delivery channel, a catalogue of
8 workflow message templates, and an honest OpenClaw readiness verdict.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-ai-council-runtime.md`
  (verdict: approve-with-conditions — dry-run visibility only).
- **Posture:** notification-only, send-disabled, dry-run by construction.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/transport.ts` | The transport module — pure, no I/O. |
| `lib/pulse/transport.test.ts` | 18 tests. |
| `components/observer/notification-transport.tsx` | Read-only dashboard panel. |
| `scripts/pulse-notify.mjs` | Extended with `--templates` (mirrors transport.ts). |

## The transport abstraction

`NotificationTransport` exposes exactly one method — `deliver()` — a **dry run**
that renders the outbound text and transmits nothing. There is no `send`,
`transmit`, `post`, or `dispatch` method anywhere in the module.

- `TransportMode` has exactly one value — `"dry-run"`. A `"live"` mode is **not
  representable**: a live transport cannot be constructed by mistake.
- `TransportDelivery.delivered` is the literal `false` — "this reached a phone"
  is unrepresentable.
- `dryRunTransport` is `DEFAULT_TRANSPORT` — it holds no network code, no
  OpenClaw client, no secrets. "Cannot send" is a structural fact.

## The 8 message templates

One template per workflow checkpoint a human may want to see:

`task-started` · `codex-planning` · `claude-executing` · `gitnexus-analyzed` ·
`tests-passed` · `tests-failed` · `approval-needed` · `task-completed`

`renderTemplate(key, ctx)` is pure: it renders a bounded `title` + `body`. The
`tests-failed` and `approval-needed` templates render at **attention** priority;
the rest are normal. `npm run notify -- --templates` prints the catalogue.

## OpenClaw readiness detection

`evaluateTransportReadiness(probe)` reports the gates that must all clear before
a real outbound transport is even considered. Two gates — **Parth approval**
and a **fresh Codex review** — are human decisions, not probe facts, so
`realSendAvailable` is **structurally `false`** regardless of the probe.

The audited probe (`AUDITED_OPENCLAW_PROBE`, 2026-05-18): the `openclaw` CLI and
config exist, but the global build is the stale `2026.2.3-1` (not the canonical
clone), Full Disk Access is unconfirmed, and the iMessage channel is unverified.
**6 of 8 gates are unmet.**

## Strict boundaries (Codex conditions, enforced structurally)

- No inbound message reader, reply parser, or phone-command grammar.
- No webhook listener, daemon, watcher, scheduler, or polling loop.
- No OpenClaw send/invoke path — readiness detection inspects facts only.
- `dry-run` is the only constructable mode; a non-dry-run branch is **absent**,
  not disabled by config. A test asserts live mode cannot be constructed.

## STOP LINE

A fresh Codex review + Parth approval is required before: real phone/iMessage/
OpenClaw send, any inbound channel, Messages.app access, or wiring the transport
to a non-mock channel. Until then the transport is dry-run only.
