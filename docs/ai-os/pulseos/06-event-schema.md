# PulseOS Event Schema

The event schema is the **contract** of PulseOS. Every meaningful step emits
one event; the event log (`hub/feed.jsonl`) is the live feed, the audit trail,
and the source the Canvas animates from. Per the Codex review, the schema is
built **first** — UI and collectors come after.

- **Machine schema:** `events/pulse-event.schema.json` (JSON Schema draft
  2020-12).
- **Sample feed:** `events/sample-feed.jsonl` — one realistic Helix-style task.
- **Append-only.** Events are never edited or deleted. A correction is a new
  event, not a mutation.

## Event envelope (every event)

| Field | Type | Meaning |
|-------|------|---------|
| `id` | string | Unique event id (`evt-<ts>-<n>`) |
| `seq` | integer | Monotonic append order within the log |
| `ts` | string | ISO-8601 UTC timestamp |
| `type` | string | One of the 15 event types below |
| `task_id` | string | The task this event belongs to |
| `rail` | string | Emitting rail (`codex`/`claude`/`gitnexus`/`research`/`local-llm`/`memory`/`phone`/`dashboard`/`validation`) |
| `summary` | string | One-line human-readable description (feed row text) |
| `severity` | string | `info` / `warn` / `error` |
| `payload` | object | Type-specific fields (below) |

A consumer that receives an event **only records and renders it**. An event
never causes another action — no consumer auto-triggers a producer (Codex
review §4).

## The 15 event types

| Type | Emitted when | Key payload |
|------|--------------|-------------|
| `task.created` | A task enters the Hub | `title`, `project`, `parent` |
| `agent.started` | A rail picks up work | `agent`, `role` |
| `agent.message` | A result/message moves between nodes | `from`, `to`, `text` |
| `agent.handoff` | Work passes rail → rail | `from_rail`, `to_rail`, `reason` |
| `file.touched` | A file is read/edited in the run | `path`, `mode` (`read`/`edit`/`create`) |
| `gitnexus.analysis` | Impact / blast-radius computed | `target`, `risk`, `affected_count` |
| `codex.plan.ready` | Codex produced a plan | `plan_ref`, `steps` |
| `claude.execution.started` | Claude began a scoped edit | `scope`, `files_expected` |
| `test.started` | A test/build run began | `suite` |
| `test.passed` | Tests passed | `suite`, `passed`, `duration_ms` |
| `test.failed` | Tests failed | `suite`, `failed`, `first_failure` |
| `human.approval.required` | Work needs Parth | `reason`, `risk`, `approval_id` |
| `phone.report.sent` | A phone summary was sent (or mocked) | `checkpoint`, `text`, `mock` |
| `memory.updated` | An Obsidian/memory entry was written | `note`, `kind` |
| `task.completed` | A task reached `done`/`failed` | `result`, `outcome` |

## Status / lifecycle derivation

The Canvas does not store task status separately — it **derives** it from the
event stream:

- `task.created` → `idle`
- `agent.started` / `claude.execution.started` → `running`
- `gitnexus.analysis` with HIGH/CRITICAL risk, or `test.failed` → `blocked`
- `human.approval.required` (unresolved) → `needs-human`
- `codex.plan.ready` pending verdict → `reviewing`
- `task.completed` → `done` / `failed`

Graph edges are derived too: `agent.handoff` → a handoff edge; `agent.message`
→ a communication edge; a task referencing another → a dependency edge.

## Validation

Every event is validated against `pulse-event.schema.json` on ingest. **Invalid
events are surfaced as `rejected/invalid` in the feed — never silently
dropped or silently accepted** (Codex review §3). Validation is pure: it reads
and classifies; it never executes.

## Why JSONL, append-only

- A flat append-only log has no mutation surface — it cannot be "used" to act.
- It is trivially diffable, greppable, and human-auditable.
- It is the same shape Obsidian-friendly logs and the Phase 6 audit log take —
  consistent across the AI OS.
