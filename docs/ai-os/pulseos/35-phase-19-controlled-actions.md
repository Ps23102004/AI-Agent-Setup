# PulseOS — Phase 19: Controlled Actions

Phase 12 gave PulseOS a no-op demo action gateway. Phase 19 adds the first
**real** controlled actions — but every one is non-destructive, and every run
is gated by an allowlist, an approval, an audit log, and a kill switch.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "no arbitrary shell, no destructive actions, no git push; allowlisted,
  reversible, dry-runnable, scoped, audited; kill switch + rollback notes").
- **Posture:** allowlist-only, non-destructive, gated, audited.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/controlled-actions.ts` | The allowlist + gate — pure. |
| `lib/pulse/controlled-actions.test.ts` | 19 tests. |
| `scripts/pulse-control.mjs` | `list` / `run` / `kill` / `resume` / `status` CLI — the real runner. |
| `scripts/pulse-control.test.ts` | 11 parity + behaviour tests. |
| `components/observer/controlled-actions.tsx` | Read-only panel — allowlist, kill-switch state, audit log. |
| `lib/server/observer-source.ts` | Adds `controlResults` + `killSwitchEngaged` to the payload. |

## The allowlist — 5 non-destructive actions

| Action id | Command | Rollback |
|-----------|---------|----------|
| `git-status` | `git status --short --branch` | Read-only. |
| `npm-test` | `npm test --silent` | No persistent change. |
| `npm-build` | `npm run build --silent` | `.next/` is regenerable. |
| `gitnexus-analyze` | `npx gitnexus analyze` | `.gitnexus/` is regenerable. |
| `pulse-emit` | `node scripts/pulse-emit.mjs --help` | Usage mode emits nothing. |

No `git push`, no delete, no force, no destructive command — a test asserts it.

## No arbitrary shell — structural

A controlled action is a NAME that resolves to a **fixed `argv`** (`command` +
`args[]`). The runner uses `execFile` — `shell: false`, never `exec`, never a
command string from input. An arbitrary shell command is **not representable**:
there is no command-string field, and `FORBIDDEN_CONTROL_KEYS` rejects
`command` / `cmd` / `shell` / `argv` / `eval` on a record.

## The four gates (`evaluateActionGate`)

A real run (`--execute`) clears, in order:

1. **Allowlist** — `actionId` must be one of the 5.
2. **Kill switch** — `.pulseos/KILL` must be absent. `pulse-control kill`
   engages it; while engaged, every action is `blocked`.
3. **`--execute`** — without it the action is `dry-run` (previewed, not run).
4. **Approval grant** — a valid, active Phase 18 `ApprovalGrant` whose
   `requestedAction` matches the action and whose ledger hash chain is intact.

Every attempt — `dry-run` / `completed` / `rejected` / `blocked` / `killed` — is
appended to `.pulseos/control-log.jsonl`.

## Verification (2026-05-18)

- 336 tests pass (was 312; +30). `npm run build` compiles. Observer serves
  `controlResults` + `killSwitchEngaged`.
- The full gate was exercised end-to-end: dry-run preview; `--execute` rejected
  with no grant; a real `git status` ran (exit 0) under a matching active
  grant; the kill switch blocked a run; `resume` cleared it.

## STOP LINE

A fresh Codex review + Parth approval is required before: adding any action to
the allowlist, any destructive action, `git push`, autonomous/scheduled runs,
or letting the PulseOS web app trigger a run. Until then the runner is
operator-invoked, allowlist-only, and non-destructive.
