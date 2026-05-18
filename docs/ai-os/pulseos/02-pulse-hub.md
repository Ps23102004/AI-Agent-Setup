# PulseOS Hub

The Hub is PulseOS's **single source of truth** — the 47-Pulse "Pulse Hub"
mapped to Parth's AI OS. Every rail reads and writes Hub state; the Canvas only
renders it. "Context never resets" because the Hub persists between sessions.

> **Phase 1 form:** the Hub is a set of **local JSON files** in
> `tools/dashboard/<surface>/.pulseos/` — read-only to the dashboards, written
> only by the operator/collectors. No database, no service, no network. This
> keeps the Observer prototype trivially safe and inspectable.

## What the Hub owns

| Store | Holds | Phase 1 source |
|-------|-------|----------------|
| **Active tasks** | The current task(s): id, title, status, owning rail, project, parent | `hub/tasks.json` |
| **Agent registry** | Every agent/tool: id, rail, kind, status, scope, last-seen | `hub/agents.json` |
| **Shared state** | Facts the current run has established — so every rail sees what one rail learned | `hub/state.json` |
| **Session history** | Past sessions: id, task, rails involved, outcome, transcript ref | `hub/sessions/` |
| **Telemetry stream** | The append-only event feed (`06-event-schema.md`) | `hub/feed.jsonl` |
| **Obsidian memory links** | Links from a task/decision to its vault note | field on tasks + `hub/memory-links.json` |
| **Project graph** | Projects and their relationships (Helix, AI OS, Air Quality, Devtanya, university) | `hub/projects.json` |
| **Human approvals** | Pending + resolved approval requests | `hub/approvals.json` |

## Task status model

`idle` → `running` → (`blocked` | `needs-human` | `reviewing`) → `done`
(or `failed`). The same six states drive node colour on the Canvas.

- **idle** — created, not started.
- **running** — a rail is actively working it.
- **blocked** — waiting on a dependency (a test, another task).
- **needs-human** — waiting on Parth (an approval or an answer).
- **reviewing** — on the Codex rail for plan/diff review.
- **done** / **failed** — terminal.

## Shared state — the "world model" split

- **Hub `state.json`** = *live working memory* — facts true for the current
  run. Ephemeral; safe to discard when the task closes.
- **Obsidian vault** = *durable world model* — decisions, logs, design docs.
  The Hub holds a *link* to the note; the note is the record.

When a task closes, the Memory rail (`04-agent-rails.md`) distils Hub state
into an Obsidian entry. The Hub never becomes the long-term memory — that
would duplicate Obsidian and rot.

## Approvals

An approval request is a Hub record: `id`, `task_id`, `rail`, `reason`, the
exact thing being approved, `risk`, `status` (`pending`/`approved`/`rejected`),
`requested_at`, `resolved_at`, `resolved_by`. A `human.approval.required` event
moves its task to `needs-human` and pauses the strand. Only Parth resolves it.

> Phase 1 *displays* approvals and lets Parth record a decision in the file.
> It does **not** execute anything on approval — execution is Phase 6.

## What the Hub is NOT

- Not a scheduler — it never starts work on its own.
- Not an executor — it stores state; rails do the work, gated as their docs say.
- Not a network service in Phase 1 — local files only, no ports, no auth
  surface, no remote writers.
- Not the long-term memory — that is Obsidian.

## Schema sketch (Phase 1, illustrative)

```jsonc
// hub/tasks.json
[{
  "id": "task-2026-0517-01",
  "title": "Design Parth PulseOS",
  "status": "running",            // idle|running|blocked|needs-human|reviewing|done|failed
  "rail": "claude",               // rail currently holding it
  "project": "ai-os",
  "parent": null,
  "obsidian_note": "06 - AI Setup/AI-OS Curated Workflow Upgrade.md",
  "created_at": "2026-05-17T10:00:00Z"
}]
```

The authoritative field list lives with the event schema in
`06-event-schema.md`; `events/pulse-event.schema.json` is the machine copy.
