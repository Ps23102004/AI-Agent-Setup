# PulseOS Emission Protocol

How the workflow operator emits `PulseEvent`s into the Observer — the Phase 3
Slice 3 protocol. Emission is a **manual discipline**, like "update the
Obsidian log after major work" — never automation.

- **Governs:** `pulse-emit` (`tools/dashboard/pulseos/scripts/pulse-emit.mjs`).
- **Authority:** the signed operator-local telemetry exception
  (`../governance/pulseos-telemetry-exception.md`).

## Governance boundary — events describe, never instruct

An emitted event **records a fact that already happened**. It must never
instruct, authorize, or trigger anything. PulseOS remains read-only: no
component writes, emits, schedules, or acts on these events. A
`human.approval.required` event records that approval *was asked for* — it is
**not** an approval. An `agent.handoff` event records that a handoff
*happened* — it is **not** authority to act.

## Allowed event types (15)

`task.created` · `agent.started` · `agent.message` · `agent.handoff` ·
`file.touched` · `gitnexus.analysis` · `codex.plan.ready` ·
`claude.execution.started` · `test.started` · `test.failed` · `test.passed` ·
`human.approval.required` · `phone.report.sent` · `memory.updated` ·
`task.completed`

## Allowed rails (9)

`codex` · `claude` · `gitnexus` · `research` · `local-llm` · `memory` ·
`phone` · `dashboard` · `validation`

## Event shape

Every event is one JSON object with exactly these fields:

| Field | Rule |
|-------|------|
| `id` | non-empty string (convention: `evt-<ISO-ts>-<n>`) |
| `seq` | non-negative integer — append order |
| `ts` | ISO-8601 UTC timestamp |
| `type` | one of the 15 event types |
| `task_id` | non-empty string |
| `rail` | one of the 9 rails |
| `summary` | non-empty string, ≤ 240 chars — one human-readable line |
| `severity` | `info` · `warn` · `error` |
| `payload` | object — **scalar values only**, **non-imperative** (below) |

## Payload rules

- Payload **values must be scalars** (string / number / boolean / null). No
  nested objects, no arrays.
- Payload is **descriptive metadata only** — facts about what happened.
- **Forbidden keys** (imperative / authority-bearing / secret) — `pulse-emit`
  rejects any event whose payload contains one:
  `command`, `cmd`, `exec`, `run`, `script`, `shell`, `eval`, `action`,
  `dispatch`, `callback`, `webhook`, `approve`, `approved`, `authorize`,
  `authorized`, `grant`, `permission`, `secret`, `token`, `apikey`, `api_key`,
  `password`, `credential`, `next_action`, `nextstep`, `next_step`.
- Never put credentials, tokens, or private note contents in an event.

## Valid example

```json
{"id":"evt-2026-05-18T09:00:00Z-1","seq":0,"ts":"2026-05-18T09:00:00Z",
 "type":"gitnexus.analysis","task_id":"task-42","rail":"gitnexus",
 "summary":"impact on retryWithBackoff — HIGH risk, 7 flows","severity":"warn",
 "payload":{"target":"retryWithBackoff","risk":"high","affected_count":7}}
```

## Invalid examples (rejected by `pulse-emit`)

```jsonc
// rail not one of the 9
{"...","rail":"wizard","..."}                      // rejected: rail
// imperative payload key
{"...","payload":{"command":"rm -rf /"}}           // rejected: imperative/authority/secret key
// authority-bearing payload key
{"...","payload":{"approved":true}}                // rejected: an event is not an approval
// non-scalar payload value
{"...","payload":{"detail":{"nested":1}}}          // rejected: payload values must be scalar
```

## How to emit a manual event

From `tools/dashboard/pulseos/`:

```bash
node scripts/pulse-emit.mjs '<event-json>'
# or:  npm run emit -- '<event-json>'
```

`pulse-emit` validates the event, then appends **one** line to the local,
git-ignored, bounded log `.pulseos/events.jsonl` (count cap: 2000, most
recent). It writes nothing else, runs no shell/network, and is invoked
manually by the operator — never automatically.

## How to verify it appears in the Observer

1. Run the dashboard: `npm run dev` → <http://localhost:4317/observer>.
2. `GET /api/observer` reports `eventSource: "local"` once the log has ≥ 1
   valid event; the event shows in the **Live feed**.
3. With no local log (delete `.pulseos/events.jsonl`), the Observer falls back
   to the fixture demo and reports `eventSource: "fixture"`.

The runtime log is **non-authoritative, non-audit, local-only, and
disposable** — deleting it simply returns the fixture demo.

## Proof event (Phase 3 Slice 3)

The first real event emitted through this pipeline, end-to-end:

| Field | Value |
|-------|-------|
| `id` | `evt-2026-05-18T04:29:21Z-1` |
| `type` | `task.completed` |
| `task_id` | `task-2026-0518-pulseos-phase3` |
| `rail` | `claude` |
| `ts` | `2026-05-18T04:29:21Z` |
| `summary` | PulseOS Phase 3 complete — pulse-emit, Observer ingestion, emission protocol |
| `payload` | `{"result":"done","project":"ai-os","phase":"3"}` |

**Verified:** `pulse-emit` appended it to `.pulseos/events.jsonl`;
`GET /api/observer` returned it with `eventSource: "local"`; `/observer`
rendered it in the Live feed (HTTP 200). The emit → log → read → render
pipeline works end-to-end.
