---
name: octogent-dashboard
description: Placement and safety protocol for Octogent — the specialist terminal / agent-coordination layer. Status/read-only first; sessions are gated.
---

# Octogent Dashboard

Octogent is the specialist terminal / agent-coordination layer. It is currently
**dormant** (vendored; not installed or started). This skill defines its placement.

## Staged integration

1. **Read-only status** (Phase 9, after read-only MCP) — health, specialist
   inventory, and API status on `:8787` when started manually. No auto-start.
2. **Specialist sessions** (after Phase 6 + 7) — approved, scoped,
   transcript-logged, timed-out specialist sessions.

## Rules

- No automatic Octogent startup in the read-only phase.
- Specialist execution is gated behind the Phase 6 safety model plus
  Octogent-specific sandbox rules.
- Specialist output is reviewed before any downstream action.
- See `docs/ai-os/ruflo-octogent-placement.md`.
