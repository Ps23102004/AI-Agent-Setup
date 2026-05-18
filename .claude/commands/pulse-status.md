---
description: Check the PulseOS and PulseCore dashboards — read-only status only.
argument-hint: (none)
---

Report the read-only status of the two AI-OS dashboards.

## Steps

1. **PulseOS** (monitoring) — probe `http://localhost:4317`, and if up, `/api/status`.
2. **PulseCore** (orchestration graph) — probe `http://localhost:4318`, and if up, `/api/graph`.
3. Report: reachable yes/no, node / agent counts, and any offline systems.

Read-only — HTTP `GET` only. This command never triggers an action on either
dashboard. It is distinct from `/status`, which covers the whole AI-OS stack;
`/pulse-status` is scoped to just the two dashboards.
