# PulseOS — Phase 18: The Approval Bridge

Phase 10 gave PulseOS an `ApprovalIntent` — a record that a human was asked to
approve something. Phase 18 adds the **bridge**: an `ApprovalGrant` that hardens
an intent into a governance record with the metadata Codex required — operator
identity, scope, expiry, target, risk, requested action, and a tamper-evident
audit chain.

- **Date:** 2026-05-18
- **Reviewed by:** Codex CLI — `codex-review-phases-15-23.md` (boundary:
  "approval capture still does not release work; records include operator
  identity, scope, expiry, risk, target, and tamper-evident audit linkage").
- **Posture:** approval UI / ledger only — a grant records authority; it never
  executes or releases anything.

## What was built

| Artefact | What it is |
|----------|------------|
| `lib/pulse/approval-bridge.ts` | The bridge — pure: `ApprovalGrant`, hashing, chain verification, expiry. |
| `lib/pulse/approval-bridge.test.ts` | 21 tests. |
| `scripts/pulse-approval-grant.mjs` | `grant` / `verify` / `list` CLI. |
| `scripts/pulse-approval-grant.test.ts` | 8 parity + behaviour tests. |
| `components/observer/approval-bridge.tsx` | Read-only panel — verifies the chain on render. |
| `lib/server/observer-source.ts` | Adds `approvalGrants` to the Observer payload. |

## The ApprovalGrant

An `ApprovalGrant` is a hardened, append-only governance record. Beyond the
`ApprovalIntent` it references (`approvalId`), it carries:

- **operator** — the identity that recorded the grant;
- **scope** — `single-action` / `task` / `session` (narrower is safer);
- **expiry** — `expiresAt`; `grantStatus` reports `expired` past it;
- **target** — what the action targets (a label, never a command or a path);
- **risk** — `low` / `medium` / `high` / `critical`;
- **requestedAction** — the action name (a label, never a command);
- **contentHash + prevHash** — the tamper-evident audit chain.

## Tamper-evident audit linkage

Each grant carries a `contentHash` (a deterministic cyrb53 fingerprint of its
fields) and a `prevHash` (the previous grant's `contentHash`). The ledger is a
hash chain: `verifyGrantChain` recomputes every link — **editing any past grant
breaks the chain**. `validateApprovalGrant` rejects a grant whose recorded hash
no longer matches its content.

Honest scope: the fingerprint is a deterministic content hash, **not** a
cryptographic signature. The chain is tamper-**evident** (an edit is detected),
not tamper-**proof** (it is not signed). Signing is a separate, deferred step.

## A grant releases nothing — structural

- `approval-bridge.ts` imports nothing from `actions` or `action-gateway`.
- `FORBIDDEN_GRANT_KEYS` rejects `execute` / `release` / `run` / `dispatch`.
- The action gateway (`runAction`) is **unchanged** — it still gates on an
  `approved` `ApprovalIntent`; it does not read grants. "Approval alone never
  executes anything" stays structurally true.

## Verification (2026-05-18)

- 312 tests pass (was 288; +24, accounting for one corrected parity test).
  `npm run build` compiles. Observer serves `approvalGrants`.
- Two grants recorded via the CLI; `verify` confirmed the hash chain intact;
  the dashboard panel re-verifies on render.

## STOP LINE

A fresh Codex review + Parth approval is required before: wiring an
`ApprovalGrant` into the action gateway, phone-based approval, or cryptographic
signing of the chain. Until then a grant is a governance record only.
