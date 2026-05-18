# PulseOS Phase 10 — Approval Capture Ledger

Phase 10 lets PulseOS **capture an approval intent** — a record that a human
was asked to approve something, and what they decided — into a local,
append-only, git-ignored ledger. It is **capture, not release**: an approval
records intent; it never executes or releases work.

- **Builds on:** Phase 9 (`20-phase-9-notification-only.md`) — the
  `human.approval.required` checkpoint becomes a captured `ApprovalIntent`.
- **Approval of record:** the Codex CLI Phase 10–12 implementation review
  (`codex-review-phases-10-12-implementation.md`) — *"Phase 10 `ApprovalIntent`
  separate type / append-only mock ledger / CLI / read-only dashboard /
  forbidden-key validation — SAFE NOW."*
- **Status:** **Phase 10 COMPLETE — 2026-05-18.** Implemented, tested, committed.
- **Date:** 2026-05-18.

## 1. The display → capture → release line

`21-phase-10-12-boundaries.md` drew three stages. Phase 10 implements the first
two and stops hard before the third:

| Stage | Phase 10 |
|-------|----------|
| **Display** an approval request | ✅ — the queue panel renders the ledger |
| **Capture** a decision into durable local state | ✅ — `.pulseos/approval-ledger.jsonl` |
| **Release** — an approval *causes* work | ❌ **not Phase 10** — that is the Phase 11/12 action layer |

An `approved` row releases nothing. Phase 12's executor *separately* checks for
an approved `ApprovalIntent` before running a demo action — but the approval
itself never triggers anything.

## 2. The `ApprovalIntent` record — a separate type

`ApprovalIntent` (`lib/pulse/approvals.ts`) is a **separate local record
type** — never a `PulseEvent` (changing `PulseEvent` is HIGH risk; Codex/
GitNexus re-confirmed). Fields: `id`, `task_id`, `requested_action`, `summary`,
`risk`, `status`, `created_at`, `decided_at?`, `decided_by?`. `requested_action`
is a **name a human reads** (e.g. `emit_event`) — never a command string.

## 3. Validation — forbidden keys, unknown keys, status consistency

`validateApprovalIntent` enforces, beyond a shape check:

- **Forbidden keys** — any of `command`, `cmd`, `shell`, `exec`, `spawn`,
  `run`, `script`, `eval`, `token`, `secret`, `password`, `apiKey`/`api_key`,
  `privateKey`/`private_key`, `credential`, `webhook`, `callback`, `dispatch`
  (case-insensitive) → rejected. An approval records a request; it never
  carries a command or a credential.
- **Unknown keys** — only the 9 `APPROVAL_KEYS` are allowed; anything else is
  rejected.
- **Status consistency** — `pending` carries no `decided_at`/`decided_by`;
  `approved`/`rejected` require both; `expired` requires `decided_at`.

## 4. The append-only ledger

`.pulseos/approval-ledger.jsonl` is local and git-ignored (the whole
`.pulseos/` dir is). It is **append-only**: a decision is a *new* record with
the same `id`. `foldApprovalLedger` reduces same-id records to the latest
state — no line is ever edited. `deriveApprovalQueue` folds and orders the
queue pending-first.

## 5. The CLI

`scripts/pulse-approval.mjs` (`npm run approval`):

- `create --task <id> --action <name> --summary <text> [--risk …] [--id …]`
  — appends a `pending` intent.
- `decide --id <id> --status approved|rejected --by <name>` — appends the
  decided record (refuses an already-decided id — the ledger is append-only,
  not re-decidable).
- `expire --id <id>` — appends an `expired` record.
- `list` — prints the folded ledger.

It writes **only** `.pulseos/approval-ledger.jsonl` (path-bounded, like
`pulse-emit`), runs no subprocess, opens no network connection, and has no
inbound channel. Its validation **mirrors** `approvals.ts`; the parity test
(`pulse-approval.test.ts`) fails CI on drift.

## 6. The read-only panel

`components/observer/approval-status.tsx` renders the folded queue below the
notification-readiness panel — each intent with a status pill, `requested_action`,
risk, summary, and decision info. **There is no decide button** — decisions are
captured by the CLI. The panel reads the existing `/api/observer` payload
(`ObserverPayload.approvals`); no new route, no write path.

## 7. Safety invariants (binding — all hold)

1. **No execution from approval.** An `ApprovalIntent` records intent; nothing
   in Phase 10 acts on it.
2. **No inbound.** No phone reply, no remote control feeds a decision — only
   the manual `pulse-approval` CLI writes the ledger.
3. **No `PulseEvent` change.** `ApprovalIntent` is a separate type.
4. **Local-only, append-only.** The ledger lives under git-ignored `.pulseos/`;
   no line is ever edited; the CLI is path-bounded to `.pulseos/`.
5. **Forbidden keys rejected** at validation — both in `approvals.ts` and the
   mirrored CLI.
6. **No new route, no write path in the dashboard**; the panel is read-only.

## 8. Tests / build

`npm test` — **125 passing** (was 106; +19 — 12 for `approvals.ts`, 7 for the
CLI + parity). `npm run build` — clean. The CLI was verified manually:
`create` → pending, `decide --status approved` → approved (append-only, folded
to latest).

## 9. STOP

Phase 10 is **capture only**. The next phases are the action layer: Phase 11
designs the controlled action gateway; Phase 12 prototypes a safe executor for
three no-op demo actions, gated on an approved `ApprovalIntent`. Real phone
inbound, a real action gateway, and any execution beyond the three demo actions
stay blocked and Parth-gated.
