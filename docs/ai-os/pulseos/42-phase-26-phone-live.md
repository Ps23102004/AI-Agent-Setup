# PulseOS — Phase 26: Real Outbound Phone Notification (gated)

**Status:** built · **dry-run** (gates unmet — by design) ·
gated by `codex-review-phases-24-27.md`.

Phase 17's `pulse-phone` is dry-run **by construction** — a live mode was not
representable. Phase 26, under a fresh Codex review, builds the **gated live
path**: a stricter OpenClaw/iMessage readiness proof, and a send that *can*
transmit a real checkpoint notification — but only when every readiness gate is
met. In the current environment the gates are not all met, so it stays dry-run.

## What shipped

| Piece | What it is |
|-------|-----------|
| `lib/pulse/phone-live.ts` | The pure module — the 9 readiness gates, the all-or-nothing verdict, the `PhoneLiveSendRecord`, dispatch, validation. |
| `pulse-phone-live` CLI | `probe` (real read-only readiness probe + gate matrix) · `send` (one checkpoint event, dry-run unless every gate passes) · `list`. |
| `PhoneLive` panel | A read-only Observer panel — each attempt marked `delivered` / `failed` / `dry-run` / `blocked` honestly. |

## The 9 readiness gates — all-or-nothing

A live send needs **every** gate met. One unmet or unknown gate ⇒ `dry-run`
(Codex: "if any gate is unknown, remain dry-run").

1. OpenClaw CLI present
2. OpenClaw config present
3. **Canonical OpenClaw build confirmed**
4. Gateway reachable on loopback
5. **Messages.app Full Disk Access confirmed**
6. **iMessage channel verified healthy**
7. **Recipient on the PulseOS allowlist** (`.pulseos/phone-recipients.json`)
8. **Active approval grant** naming `phone-live` in the Phase 18 grant ledger
9. Operator `--live` flag

## The real probe result (2026-05-18)

`pulse-phone-live probe` ran a real read-only probe — `openclaw --version`,
`~/.openclaw/openclaw.json` presence, and a loopback probe of the gateway:

- **Met:** CLI present · config present · **gateway reachable on `:18789`**
  (an improvement — the Phase 13 audit had the gateway unreachable).
- **Unmet:** canonical build (the install is the stale `2026.2.3-1`, not the
  canonical clone) · Full Disk Access unconfirmed · iMessage health unverified ·
  no recipient on the PulseOS allowlist · no `phone-live` approval grant ·
  `--live` not passed.

→ **6 of 9 gates unmet ⇒ DRY-RUN.** One checkpoint send (`task-completed`,
`--live`) was exercised: it correctly stayed dry-run, rendered the message,
transmitted nothing, and recorded an honest `dry-run` record. **No iMessage was
sent.**

## The boundary — outbound-only

- **No inbound path.** No reply reader, no `openclaw message read`, no command
  grammar, no listener. The forbidden-key guard rejects every inbound shape
  (`reply`, `inbound`, `incoming`, …) and every raw-phone-number key (`target`,
  `number`, `phone`) — the record stores only an allowlist LABEL.
- **One class only.** Live sends are limited to `task-completed` /
  `approval-needed` — checkpoint notifications, no freeform body.
- **No arbitrary recipient.** A live send goes only to a recipient on
  `.pulseos/phone-recipients.json`; the transmission is a fixed `execFile` argv
  (`openclaw message send`), no shell.

## Stop lines (carried from the Codex review)

If any gate is unknown, remain dry-run · no inbound reads · no reply parser ·
no phone command grammar · no Messages-history scraping · no arbitrary recipient
· no freeform live body.

## Tests

`lib/pulse/phone-live.test.ts` (16) + `scripts/pulse-phone-live.test.ts` parity
(7). They cover: the all-or-nothing gate matrix (every single unmet gate keeps
it dry-run); the audited environment evaluates dry-run; dispatch (dry-run,
blocked, live-delivered, live-failed); the inbound / phone-number / imperative
forbidden-key guards; the dry-run / delivered consistency invariants; and the
`.mjs` ↔ `.ts` parity. **488 tests pass; `npm run build` clean.**

## Real / mock / blocked

- **Real:** the readiness probe (a real read-only OpenClaw probe); the gate
  matrix; the gated send path; the `execFile` transmission (structurally
  reachable only when all gates pass); the read-only Observer panel.
- **Dry-run:** every send in this environment — 6 of 9 gates unmet.
- **Blocked:** a real iMessage delivery — needs the canonical OpenClaw build,
  confirmed Full Disk Access, a verified iMessage channel, a recipient
  allowlist, and a `phone-live` approval grant. These are operator/environment
  steps, not code gaps. Inbound phone control remains permanently out of scope.
