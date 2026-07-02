# Execution Scopes, Trust Boundaries & Secrets Policy

Defines how capability is bounded. Specification only — scope tokens are not
issued or enforced at runtime in Phase 2B.

## Scope tokens

A **scope token** is an explicit, time-bounded grant of a narrow capability to
one subject (an agent or a server). Deny-by-default: with no token, nothing is
permitted. Schema: `schemas/scope-token.schema.json`.

A token names:

- **subject** — who it is granted to.
- **grants** — a map of resource → allowed operations.
- **constraints** — path allowlists, command allowlists, rate limits, byte caps.
- **expiry** — tokens are short-lived; expiry fails closed.
- **issuedBy** — the authority that issued it (never the subject itself).

## Scoped resources

| Resource | Read-only grant | Action grant (Phase 6+) |
|----------|-----------------|--------------------------|
| `filesystem` | read specific paths | write specific allowlisted paths |
| `shell` | — | run specific allowlisted commands |
| `network` | localhost GET only | approved outbound calls |
| `mcp` | call read-only tools | call approved action tools |
| `obsidian` | metadata / search | write approved memory notes |
| `openclaw` | channel/status read | approved outbound IO |
| `ruflo` | telemetry read | dispatch approved jobs |
| `octogent` | status read | approved specialist sessions |

In Phases 2B–5 only the **read-only** column is ever in play. The action column
is documented here so Phase 6 has a target contract — it is not granted.

## Trust boundaries

- **In-repo** — Claude Code edits within the repo workspace under a scoped task.
- **Local host** — read-only probes of localhost services (PulseOS, PulseCore,
  GitNexus, Ollama, Hermes (OpenClaw), Octogent).
- **External** — anything off-host (messaging, network mutation) is across a
  hard trust boundary and is `external-io` (human-approved, Phase 10).
- **Browser** — dashboards (PulseOS/PulseCore) are an untrusted display surface:
  no secrets, no raw Obsidian note contents, no execution endpoints.

## Secrets policy

- Secrets are never committed, never logged, never printed, never placed in
  filenames, configs, manifests, schemas, or browser-facing payloads.
- Secrets are read at runtime from the environment / keychain only.
- Audit events store **hashes**, never raw secret-bearing inputs.
- Any file that may hold credentials is excluded from indexing and retrieval.

## Least privilege

Every grant is the narrowest that lets the task succeed. Broad or standing
grants are not issued. A subject cannot widen its own scope.
