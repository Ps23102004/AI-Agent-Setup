# PulseOS — Phase 17: Outbound Phone Notifications

Phase 13 gave PulseOS a dry-run transport and an honest OpenClaw readiness
verdict. Phase 17 adds the **dispatch + audit layer**: a `PhoneSendRecord` for
each outbound workflow notification, the 5 allowed events, a real read-only
OpenClaw probe, and the rule that keeps every send dry-run.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "outbound-only; no inbound reads, no reply parser, no command grammar; every
  send has dry-run preview, approval record, and audit result").
- **Posture:** outbound-only, dry-run by construction — *"OpenClaw outbound
  only if safe; else dry-run."* The audited environment is not safe → dry-run.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/phone-dispatch.ts` | The dispatch layer — pure: 5 events, send decision, dispatch, validation. |
| `lib/pulse/phone-dispatch.test.ts` | 21 tests. |
| `scripts/pulse-phone.mjs` | `probe` / `send` / `list` CLI — the real read-only probe + dry-run dispatch. |
| `scripts/pulse-phone.test.ts` | 12 parity + behaviour tests. |
| `components/observer/phone-sends.tsx` | Read-only dashboard panel. |
| `lib/server/observer-source.ts` | Adds `phoneSends` to the Observer payload. |

## The 5 outbound events

A fixed allowlist — a subset of the 8 Phase 13 templates:

`task-started` · `tests-passed` · `tests-failed` · `approval-needed` ·
`task-completed`

An event outside the allowlist yields a `blocked` record — still auditable,
never transmitted.

## Dry-run by construction

- `SendMode` has exactly one value — `"dry-run"`. `PhoneSendRecord.delivered`
  is the literal `false`. A live mode is not representable.
- `decideSend` consults `evaluateTransportReadiness`. Two gates — Parth approval
  and a fresh Codex review — are human decisions, never probe facts, so
  `realSendAvailable` is structurally `false`: dispatch is **always** dry-run.
- `pulse-phone probe` is a **real read-only** check — it scans `PATH` for the
  `openclaw` executable and checks `~/.openclaw/openclaw.json`. It spawns
  nothing and opens no socket. The deeper gates (canonical build, Full Disk
  Access, gateway, iMessage health) need a running OpenClaw, so they are kept
  honestly `false` — unverified, never assumed.

## No inbound — structural

`phone-dispatch.ts` has zero inbound surface: no reply field, no incoming
message, no command grammar, no parser, no listener. `FORBIDDEN_PHONE_KEYS`
rejects every inbound shape (`reply`, `inbound`, `incoming`, `command`,
`webhook`, `listener`, …) — a record carrying one is rejected by validation.

## Verification (2026-05-18)

- 288 tests pass (was 267; +21). `npm run build` compiles. Observer serves
  `phoneSends`.
- `pulse-phone probe` ran: detected the real OpenClaw CLI + config on this host,
  deeper gates honestly `false`. Two dry-run sends recorded (`tests-passed`,
  `approval-needed`) — `delivered: false`.

## STOP LINE

A fresh Codex review + Parth approval is required before: a real outbound
transmission, wiring a live OpenClaw/iMessage channel, or any inbound channel.
Until then phone notifications are outbound-only and dry-run.
