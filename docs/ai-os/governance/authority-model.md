# Authority Model

The AI OS runs on a fixed tier model. Authority is **assigned**, never
self-claimed. This document is specification — enforcement is Phase 11.

## Tiers

### Tier 1 — Codex CLI
Top planner, architecture reviewer, safety reviewer, and **final approval
gate**. Codex reviews plans and diffs, judges safety, and APPROVEs / MODIFYs /
BLOCKs. Codex does not implement.

### Tier 2 — Claude Code
Implementation operator: file editing, testing, integration, validation.
Executes within an explicitly scoped task. Claude Code does not approve its own
action-capable work and cannot grant itself authority.

### Tier 3 — RuFlo & Octogent
Execution substrates, used **only where genuinely useful** and only after their
gating phases (8 / 9):

- **RuFlo** — parallel / swarm execution substrate.
- **Octogent** — specialist coordination / terminal layer.

Both are read-only first; execution capability is gated behind Phase 6.

### Human — Parth
The ultimate approver. Required for: any action-capable phase, high-risk
change, external IO, shell execution, secrets handling, and autonomy. Holds the
override and the kill switch.

## Support systems (not authority tiers)

| System | Role |
|--------|------|
| GitNexus | Code graph — impact / blast-radius evidence for reviews. |
| Obsidian | Persistent documentation + architecture memory. |
| PulseCore | Orchestration observability UI (read-only). |
| PulseOS | Monitoring UI. |
| Hermes (OpenClaw) | External channels / IO gateway (gated). |
| Ollama | Local LLM execution (advisory only). |
| MCP | Standardized typed tool bridge. |

## Review / approve / execute

| Function | Who |
|----------|-----|
| **Review** | Codex (plans, diffs, safety, architecture); GitNexus supplies impact evidence. |
| **Approve** | Human — for action-capable / high-risk / external-IO / autonomy work. Codex — for plan and scope sign-off. Routine docs/templates — normal repo review. |
| **Execute** | Claude Code (scoped repo work). Tier-3 substrates and action MCP servers — only after Phase 6, with approval, scope, and audit. |

## Invariants

- Authority is never self-promoted or inherited implicitly.
- The agent that builds a safety control does not self-certify it.
- A tier cannot exceed the scope tokens it was granted (see `execution-scopes.md`).
