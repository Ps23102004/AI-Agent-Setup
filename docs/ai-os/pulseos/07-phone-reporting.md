# PulseOS Phone Reporting

The Phone rail reports progress to Parth's phone and lets him reply when human
input is needed — over OpenClaw's iMessage channel. It is the "step away from
the desk and still know what's happening" surface.

> **Phase status:** P1 = **mock only** (render `phone.report.sent` events with
> `mock: true`; no real send/receive). Live notify = **P3**, after OpenClaw
> iMessage is fixed. Approve-by-text that *executes* anything = **Phase 6**.
> (Codex review §2, §4.)

## Reporting model — five checkpoints only

PulseOS sends a phone message at exactly these moments — nowhere else:

| Checkpoint | Event | Example message |
|------------|-------|-----------------|
| **Task start** | `task.created` | `▶ Started: Fix retry logic in sol-runner (Helix).` |
| **Major checkpoint** | `codex.plan.ready`, `test.passed` | `✓ Plan ready (4 steps). Tests 41/41.` |
| **Blocked** | `test.failed`, HIGH/CRITICAL `gitnexus.analysis` | `⚠ Blocked: runner tests failing (3).` |
| **Approval required** | `human.approval.required` | `❓ Approve? HIGH-risk change to retryWithBackoff. Reply YES/NO.` |
| **Completion** | `task.completed` | `■ Done: retry fix shipped. Codex: approve.` |

## Anti-spam rules (binding)

- **One message per checkpoint** — never per event. `agent.message`,
  `file.touched`, `agent.started` etc. **never** go to the phone.
- **Short** — one or two lines, ≤ 240 chars. The detail lives on the Canvas.
- **Coalesce** — multiple checkpoints within a short window merge into one
  message.
- **Quiet by default** — only `blocked` and `approval-required` are
  attention-grade; the rest are low-priority.
- **No firehose** — the phone never receives the raw event feed.

## Reply handling

- A reply to an `approval-required` message is **recorded** against the
  approval (`hub/approvals.json`) and shown on the Canvas.
- **P1–P3:** recording a reply changes Hub state only — it never executes
  anything. A `YES` marks the approval `approved`; the operator still performs
  the work.
- **Phase 6:** only after the action layer is signed may an approved reply
  release a scoped, audited action.

## OpenClaw / iMessage — current state (audit)

| Item | State |
|------|-------|
| OpenClaw gateway | **Running** — launchd `ai.openclaw.gateway`, `127.0.0.1:18789`, beta `2026.5.12-beta.1` |
| iMessage provider | **Crash-loops** — pending macOS Full Disk Access for Messages.app |
| `global-agent` dep | **Missing** from the bundled `dist/` — gateway needs the workaround |
| Global install | **Stale** (`2026.2.3-1`) — canonical is the beta clone |
| Vault reference | `06 - AI Setup/OpenClaw Setup.md` |

**Conclusion: iMessage is not yet usable.** Phone reporting stays mock until
the checklist below is cleared. PulseOS must show the Phone rail node as
`degraded` with the honest reason — never fake a working phone integration.

**Channels: only `imessage` exists.** No WhatsApp channel is configured or
implemented anywhere in this repo or in the vendored OpenClaw gateway config —
`iMessage` is the only provider referenced. If WhatsApp support is wanted,
that is new scope (a new gateway channel provider plus wiring), not a fix to
something that broke, and outbound IO of any kind is currently gated (see
`docs/ai-os/memory/decisions.md`) — it would need a future operator-authorized
phase before it could send anything for real.

## Setup / fix checklist (operator — do before P3)

1. **Grant Full Disk Access** to the OpenClaw runtime (and the terminal that
   launches it) — System Settings → Privacy & Security → Full Disk Access.
   This is what stops the iMessage provider crash-loop.
2. **Fix the missing dependency** — in the OpenClaw beta clone, add
   `global-agent`, then restart the daemon.
3. **Confirm the canonical install** — use the beta clone, not the stale
   global `2026.2.3-1`.
4. **Verify the channel** — `openclaw channels status` shows iMessage healthy;
   send one test message to Parth's number.
5. **Scope the connection** — PulseOS uses **`operator.read` scope only** for
   status; outbound send is a separate, explicit grant.
6. **Pairing, not allowlist-bypass** — keep DM policy = pairing; only Parth's
   number is paired.
7. **Re-classify the Phone rail** to `online` only after 1–6 pass; until then
   it stays `degraded`/mock.

Until this checklist is complete, `07` phone reporting remains a **mock** in
PulseOS — `phone.report.sent` events carry `"mock": true` and nothing leaves
the machine.
