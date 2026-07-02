# Approval Matrix

Defines **action classes** and the approval each requires. Specification only —
no class is enforced at runtime in Phase 2B.

## Action classes

| Class | Description | Examples |
|-------|-------------|----------|
| `read-only` | Observes state; no mutation. | status probes, graph reads, file reads |
| `advisory` | Produces suggestions/output for review; applies nothing. | local-LLM drafts, RAG retrieval |
| `repo-write` | Writes files inside the repo workspace. | code edits, doc updates |
| `shell` | Runs a shell command. | builds, tests, git |
| `external-io` | Sends/receives outside the machine. | Hermes (OpenClaw) messaging, network calls |
| `destructive` | Irreversible or hard-to-reverse. | force push, `rm -rf`, history rewrite, dropping data |
| `autonomous` | Multi-step self-directed loops. | task-completion loops, retries without per-step review |

## Approval requirements

| Class | Required approval | Confirmation | Dry-run |
|-------|-------------------|--------------|---------|
| `read-only` | none (logged) | no | n/a |
| `advisory` | none; output must be reviewed before use | no | n/a |
| `repo-write` | scoped task + Codex review before commit | no | `git diff` review |
| `shell` | Codex review; human approval for non-allowlisted commands | yes for non-allowlisted | where meaningful |
| `external-io` | **human approval, per action** | yes | yes |
| `destructive` | **explicit human approval, per action** | yes, explicit | **mandatory** |
| `autonomous` | **human approval of the loop definition + bounds** | yes | mandatory sandbox dry-run |

## Confirmation model

- Confirmation is an explicit human yes/no for a specific, fully-described action.
- Approval of one action never extends to the next, or to a broader scope.
- Confirmation text states: the action, the target, the action class, the
  blast radius, and the rollback path.

## Dry-run model

- A dry-run computes and reports the effect of an action **without applying it**.
- `destructive` and `external-io` actions must support and present a dry-run
  before any confirmation is requested.
- A dry-run is itself `read-only` / `advisory` and is logged as such.

## Destructive-action rules

- Deny by default. Never run without explicit, specific human approval.
- A `destructive` action without a documented rollback path is **blocked**.
- Force push, `git reset --hard`, `rm -rf` on tracked paths, dropping tables,
  killing shared processes, and sending messages to humans/services are
  `destructive` or `external-io` and always require confirmation.

## Failure handling

A denied or failed action fails **closed** (no partial effect) and emits an
audit event. Escalation is defined in `audit-and-rollback.md`.
